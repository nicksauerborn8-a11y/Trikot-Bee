import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  RATING_POINTS,
  buildSplitBrackets,
  createShowcaseTournament,
  getContestPhase,
  pickNextPlayableMatch,
  resolveBracketMatch,
  type AutoImportContestInput,
  type CastBracketVoteInput,
  type CastVoteInput,
  type ContestDTO,
  type ContestSubmissionDTO,
  type ContestTournamentState,
  type CreateContestInput,
  type DesignTimerContestInput,
  type LeaderboardEntryDTO,
  type SpotlightContestInput,
  type StartContestInput,
  type SubmitToContestInput,
  type TournamentActionInput,
  type UpdateContestInput,
  type VoteRating,
} from '@trikot-bee/shared';
import {
  assertCanVoteOnSubmission,
  assertContestPhase,
  assertTemplateMatchesRule,
  rankLeaderboard,
} from '../domain/contestRules.js';
import { DomainError } from '../domain/errors.js';
import type { AppDb } from '../infrastructure/db/index.js';
import {
  contestBracketVotes,
  contests,
  contestSubmissions,
  contestVotes,
  designs,
  users,
  type StoredTournamentJson,
} from '../infrastructure/db/schema.js';
import {
  buildMediaUrl,
  cloneSnapshotObject as copyR2Snapshot,
  deleteObject,
} from '../infrastructure/storage/r2Storage.js';
import { logSecurityEvent } from '../infrastructure/logging/securityLogger.js';

function isUniqueConstraintError(err: unknown): boolean {
  let current: unknown = err;
  for (let i = 0; i < 4 && current && typeof current === 'object'; i++) {
    const msg = (current as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.includes('UNIQUE constraint failed')) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

function weightToRating(weight: number): VoteRating | null {
  if (weight === 1) return 'bad';
  if (weight === 2) return 'good';
  if (weight === 3) return 'super';
  return null;
}

function asActiveTournament(raw: StoredTournamentJson | undefined): ContestTournamentState | null {
  return raw && 'stage' in raw ? raw : null;
}

function hydrateTournamentMatches(
  tournament: StoredTournamentJson | undefined,
  bracketVoteRows: Array<{ matchId: string; voterId: string; chosenSubmissionId: string }>,
  requesterId?: string
): ContestTournamentState | null {
  const active = asActiveTournament(tournament);
  if (!active) return null;

  const byMatch = new Map<
    string,
    Array<{ voterId: string; chosenSubmissionId: string }>
  >();
  for (const row of bracketVoteRows) {
    const arr = byMatch.get(row.matchId) ?? [];
    arr.push({ voterId: row.voterId, chosenSubmissionId: row.chosenSubmissionId });
    byMatch.set(row.matchId, arr);
  }

  return {
    ...active,
    matches: active.matches.map((m) => {
      const votes = byMatch.get(m.id) ?? [];
      const votesA = m.submissionAId
        ? votes.filter((v) => v.chosenSubmissionId === m.submissionAId).length
        : 0;
      const votesB = m.submissionBId
        ? votes.filter((v) => v.chosenSubmissionId === m.submissionBId).length
        : 0;
      const myVote = requesterId
        ? votes.find((v) => v.voterId === requesterId)?.chosenSubmissionId ?? null
        : null;
      return {
        ...m,
        votesA: m.winnerId && votes.length === 0 ? m.votesA : votesA,
        votesB: m.winnerId && votes.length === 0 ? m.votesB : votesB,
        myVoteSubmissionId: myVote,
      };
    }),
  };
}

function toContestDTO(
  row: typeof contests.$inferSelect,
  submissionCount: number,
  now: Date = new Date(),
  hydratedTournament?: ContestTournamentState | null
): ContestDTO {
  return {
    id: row.id,
    createdBy: row.createdBy,
    title: row.title,
    description: row.description,
    requiredTemplateId: row.requiredTemplateId,
    submissionStart: row.submissionStart,
    votingStart: row.votingStart,
    votingEnd: row.votingEnd,
    maxVotesPerUser: row.maxVotesPerUser,
    allowSelfVote: row.allowSelfVote,
    phase: getContestPhase(
      {
        submissionStart: row.submissionStart,
        votingStart: row.votingStart,
        votingEnd: row.votingEnd,
      },
      now
    ),
    submissionCount,
    spotlight:
      row.spotlightSubmissionId && row.spotlightEndsAt && row.spotlightDurationSec
        ? {
            submissionId: row.spotlightSubmissionId,
            endsAt: row.spotlightEndsAt,
            durationSec: row.spotlightDurationSec,
          }
        : null,
    designTimer:
      row.designEndsAt && row.designDurationSec
        ? {
            endsAt: row.designEndsAt,
            durationSec: row.designDurationSec,
          }
        : null,
    tournament:
      hydratedTournament !== undefined
        ? hydratedTournament
        : asActiveTournament(row.tournamentJson),
  };
}

/**
 * Race-safe helper: when a contest enters VOTING and no tournament has been started (or explicitly reset)
 * yet and at least 2 submissions exist, automatically initialize the 1-pass 3D Showcase round.
 */
async function maybeAutoStartVotingRound(
  db: AppDb,
  contestRow: typeof contests.$inferSelect,
  submissionIds: string[],
  now: Date
): Promise<typeof contests.$inferSelect> {
  const phase = getContestPhase(
    {
      submissionStart: contestRow.submissionStart,
      votingStart: contestRow.votingStart,
      votingEnd: contestRow.votingEnd,
    },
    now
  );
  if (
    phase !== 'VOTING' ||
    contestRow.tournamentJson !== null ||
    contestRow.spotlightSubmissionId !== null ||
    submissionIds.length < 2
  ) {
    return contestRow;
  }

  const state = createShowcaseTournament(submissionIds);
  const firstId = state.showcaseQueue[0]!;
  const durationSec = 30;
  const endsAt = new Date(now.getTime() + durationSec * 1000).toISOString();

  const [updated] = await db
    .update(contests)
    .set({
      tournamentJson: state,
      spotlightSubmissionId: firstId,
      spotlightDurationSec: durationSec,
      spotlightEndsAt: endsAt,
    })
    .where(and(eq(contests.id, contestRow.id), isNull(contests.tournamentJson)))
    .returning();

  if (updated) {
    return updated;
  }

  const [raced] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestRow.id))
    .limit(1);
  return raced ?? contestRow;
}

async function cloneSnapshotObject(
  bucket: R2Bucket,
  sourceKey: string,
  contestId: string,
  side: 'front' | 'back'
): Promise<string> {
  const frozenKey = await copyR2Snapshot(bucket, sourceKey, contestId, side);
  if (!frozenKey) {
    throw new DomainError(
      'PREVIEW_REQUIRED',
      400,
      'Vorschaubild im Speicher nicht gefunden oder leer. Bitte Design erneut speichern.'
    );
  }
  return frozenKey;
}

export async function listContests(db: AppDb): Promise<ContestDTO[]> {
  const now = new Date();
  const rows = await db
    .select({
      contest: contests,
      submissionCount: sql<number>`count(${contestSubmissions.id})`,
    })
    .from(contests)
    .leftJoin(contestSubmissions, eq(contestSubmissions.contestId, contests.id))
    .groupBy(contests.id)
    .orderBy(desc(contests.submissionStart));

  return rows.map((r) => toContestDTO(r.contest, Number(r.submissionCount), now));
}

export async function getContestDetail(
  db: AppDb,
  contestId: string,
  requesterId?: string,
  publicApiUrl = ''
): Promise<{
  contest: ContestDTO;
  submissions: ContestSubmissionDTO[];
  myVotesUsed: number;
  mySubmissionId: string | null;
  serverNow: string;
}> {
  const [contestRow] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contestRow) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const submissionRows = await db
    .select({
      submission: contestSubmissions,
      username: users.username,
    })
    .from(contestSubmissions)
    .innerJoin(users, eq(contestSubmissions.userId, users.id))
    .where(eq(contestSubmissions.contestId, contestId))
    .orderBy(contestSubmissions.submittedAt);

  const votedSet = new Set<string>();
  const ratingMap = new Map<string, VoteRating>();
  if (requesterId) {
    const myVotes = await db
      .select({
        submissionId: contestVotes.submissionId,
        weight: contestVotes.weight,
      })
      .from(contestVotes)
      .where(
        and(
          eq(contestVotes.contestId, contestId),
          eq(contestVotes.voterId, requesterId)
        )
      );
    for (const v of myVotes) {
      votedSet.add(v.submissionId);
      const r = weightToRating(Number(v.weight));
      if (r) ratingMap.set(v.submissionId, r);
    }
  }

  const now = new Date();
  const resolvedContestRow = await maybeAutoStartVotingRound(
    db,
    contestRow,
    submissionRows.map((s) => s.submission.id),
    now
  );

  const activeTournament = asActiveTournament(resolvedContestRow.tournamentJson);
  const bracketVoteRows = activeTournament
    ? await db
        .select({
          matchId: contestBracketVotes.matchId,
          voterId: contestBracketVotes.voterId,
          chosenSubmissionId: contestBracketVotes.chosenSubmissionId,
        })
        .from(contestBracketVotes)
        .where(eq(contestBracketVotes.contestId, contestId))
    : [];

  const hydratedTournament = hydrateTournamentMatches(
    resolvedContestRow.tournamentJson,
    bracketVoteRows,
    requesterId
  );

  const mySubmission = requesterId
    ? submissionRows.find((s) => s.submission.userId === requesterId)?.submission.id ?? null
    : null;

  return {
    contest: toContestDTO(resolvedContestRow, submissionRows.length, now, hydratedTournament),
    submissions: submissionRows.map((r) => ({
      id: r.submission.id,
      contestId: r.submission.contestId,
      userId: r.submission.userId,
      username: r.username,
      sourceDesignId: r.submission.sourceDesignId,
      title: r.submission.title,
      frozenConfigJson: r.submission.frozenConfigJson,
      frozenPreviewFrontUrl:
        buildMediaUrl(r.submission.frozenPreviewFrontKey, publicApiUrl) ?? '',
      frozenPreviewBackUrl:
        buildMediaUrl(r.submission.frozenPreviewBackKey, publicApiUrl) ?? '',
      submittedAt: r.submission.submittedAt,
      hasVoted: requesterId ? votedSet.has(r.submission.id) : false,
      myRating: requesterId ? ratingMap.get(r.submission.id) ?? null : null,
    })),
    myVotesUsed: votedSet.size,
    mySubmissionId: mySubmission,
    serverNow: now.toISOString(),
  };
}

export async function createContest(
  db: AppDb,
  creatorId: string,
  input: CreateContestInput
): Promise<ContestDTO> {
  const [created] = await db
    .insert(contests)
    .values({
      id: crypto.randomUUID(),
      createdBy: creatorId,
      title: input.title,
      description: input.description,
      requiredTemplateId: input.requiredTemplateId ?? null,
      submissionStart: input.submissionStart,
      votingStart: input.votingStart,
      votingEnd: input.votingEnd,
      maxVotesPerUser: input.maxVotesPerUser,
      allowSelfVote: input.allowSelfVote,
    })
    .returning();

  return toContestDTO(created!, 0);
}

export async function updateContest(
  db: AppDb,
  contestId: string,
  input: UpdateContestInput
): Promise<ContestDTO> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const submissionStart = input.submissionStart ?? existing.submissionStart;
  const votingStart = input.votingStart ?? existing.votingStart;
  const votingEnd = input.votingEnd ?? existing.votingEnd;

  if (
    !(
      new Date(submissionStart) < new Date(votingStart) &&
      new Date(votingStart) < new Date(votingEnd)
    )
  ) {
    throw new DomainError(
      'INVALID_SCHEDULE',
      400,
      'submissionStart < votingStart < votingEnd muss erfüllt sein.'
    );
  }

  const updatedPhase = getContestPhase({ submissionStart, votingStart, votingEnd });
  const clearReset =
    (updatedPhase === 'UPCOMING' || updatedPhase === 'SUBMISSION') &&
    existing.tournamentJson &&
    'reset' in existing.tournamentJson;

  const [updated] = await db
    .update(contests)
    .set({
      title: input.title ?? existing.title,
      description: input.description ?? existing.description,
      requiredTemplateId:
        input.requiredTemplateId !== undefined
          ? input.requiredTemplateId
          : existing.requiredTemplateId,
      submissionStart,
      votingStart,
      votingEnd,
      maxVotesPerUser: input.maxVotesPerUser ?? existing.maxVotesPerUser,
      allowSelfVote: input.allowSelfVote ?? existing.allowSelfVote,
      ...(clearReset ? { tournamentJson: null } : {}),
    })
    .where(eq(contests.id, contestId))
    .returning();

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return toContestDTO(updated!, Number(countRow?.count ?? 0));
}

/**
 * Manually starts an UPCOMING/CLOSED contest into SUBMISSION, or advances SUBMISSION into VOTING,
 * while preserving the planned phase durations and strict timestamp ordering.
 */
export async function startContest(
  db: AppDb,
  contestId: string,
  input: StartContestInput = {},
  now: Date = new Date()
): Promise<ContestDTO> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const currentPhase = getContestPhase(
    {
      submissionStart: existing.submissionStart,
      votingStart: existing.votingStart,
      votingEnd: existing.votingEnd,
    },
    now
  );

  const minPhaseMs = 60 * 60 * 1000; // at least 1 hour
  const defaultPhaseMs = 7 * 24 * 60 * 60 * 1000;
  const origSubMs =
    new Date(existing.votingStart).getTime() - new Date(existing.submissionStart).getTime();
  const origVoteMs =
    new Date(existing.votingEnd).getTime() - new Date(existing.votingStart).getTime();
  const subDurationMs = Number.isFinite(origSubMs) && origSubMs >= minPhaseMs ? origSubMs : defaultPhaseMs;
  const voteDurationMs = Number.isFinite(origVoteMs) && origVoteMs >= minPhaseMs ? origVoteMs : defaultPhaseMs;

  const targetPhase: 'SUBMISSION' | 'VOTING' =
    input.targetPhase ??
    (currentPhase === 'UPCOMING' || currentPhase === 'CLOSED'
      ? 'SUBMISSION'
      : currentPhase === 'SUBMISSION'
        ? 'VOTING'
        : (() => {
            throw new DomainError(
              'CONTEST_ALREADY_VOTING',
              409,
              'Die Abstimmung für diesen Wettbewerb läuft bereits.'
            );
          })());

  let submissionStart: string;
  let votingStart: string;
  let votingEnd: string;

  if (targetPhase === 'SUBMISSION') {
    if (currentPhase === 'SUBMISSION') {
      throw new DomainError(
        'CONTEST_ALREADY_ACTIVE',
        409,
        'Die Einreichungsphase für diesen Wettbewerb läuft bereits.'
      );
    }
    const startMs = now.getTime() - 1000;
    submissionStart = new Date(startMs).toISOString();
    votingStart = new Date(startMs + subDurationMs).toISOString();
    votingEnd = new Date(startMs + subDurationMs + voteDurationMs).toISOString();
  } else {
    if (currentPhase === 'VOTING') {
      throw new DomainError(
        'CONTEST_ALREADY_VOTING',
        409,
        'Die Abstimmung für diesen Wettbewerb läuft bereits.'
      );
    }
    const voteStartMs = now.getTime() - 1000;
    const existingSubMs = new Date(existing.submissionStart).getTime();
    submissionStart = new Date(
      Math.min(existingSubMs, voteStartMs - 60_000)
    ).toISOString();
    votingStart = new Date(voteStartMs).toISOString();
    votingEnd = new Date(voteStartMs + voteDurationMs).toISOString();
  }

  const clearReset =
    existing.tournamentJson && 'reset' in existing.tournamentJson ? { tournamentJson: null } : {};

  const clampRunningDesignTimer =
    targetPhase === 'VOTING' &&
    existing.designEndsAt &&
    Date.parse(existing.designEndsAt) > now.getTime()
      ? { designEndsAt: now.toISOString() }
      : {};

  const [updated] = await db
    .update(contests)
    .set({
      submissionStart,
      votingStart,
      votingEnd,
      ...clearReset,
      ...clampRunningDesignTimer,
      ...(targetPhase === 'SUBMISSION'
        ? {
            spotlightSubmissionId: null,
            spotlightEndsAt: null,
            spotlightDurationSec: null,
          }
        : {}),
    })
    .where(eq(contests.id, contestId))
    .returning();

  const subRows = await db
    .select({ id: contestSubmissions.id })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId))
    .orderBy(contestSubmissions.submittedAt);

  const finalRow =
    targetPhase === 'VOTING'
      ? await maybeAutoStartVotingRound(
          db,
          updated!,
          subRows.map((s) => s.id),
          now
        )
      : updated!;

  return toContestDTO(finalRow, subRows.length, now);
}

export async function deleteContestSubmission(
  db: AppDb,
  bucket: R2Bucket,
  contestId: string,
  submissionId: string
): Promise<void> {
  const [existing] = await db
    .select()
    .from(contestSubmissions)
    .where(
      and(
        eq(contestSubmissions.id, submissionId),
        eq(contestSubmissions.contestId, contestId)
      )
    )
    .limit(1);

  if (!existing) {
    throw new DomainError('SUBMISSION_NOT_FOUND', 404, 'Einreichung nicht gefunden.');
  }

  const [contestRow] = await db
    .select({ tournamentJson: contests.tournamentJson })
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  const activeTournament = asActiveTournament(contestRow?.tournamentJson);
  const tournamentRefsSub = Boolean(
    activeTournament &&
      (activeTournament.showcaseQueue.includes(submissionId) ||
        activeTournament.matches.some(
          (m) => m.submissionAId === submissionId || m.submissionBId === submissionId
        ))
  );

  await db
    .update(contests)
    .set({
      spotlightSubmissionId: null,
      spotlightEndsAt: null,
      spotlightDurationSec: null,
      ...(tournamentRefsSub ? { tournamentJson: { reset: true } } : {}),
    })
    .where(
      tournamentRefsSub
        ? eq(contests.id, contestId)
        : and(eq(contests.id, contestId), eq(contests.spotlightSubmissionId, submissionId))
    );

  if (tournamentRefsSub) {
    await db.delete(contestBracketVotes).where(eq(contestBracketVotes.contestId, contestId));
  }

  await db.delete(contestSubmissions).where(eq(contestSubmissions.id, submissionId));

  logSecurityEvent('ADMIN_ACTION', {
    action: 'delete_submission',
    contestId,
    submissionId,
    resetTournament: tournamentRefsSub,
  });

  await Promise.all(
    [existing.frozenPreviewFrontKey, existing.frozenPreviewBackKey]
      .filter(Boolean)
      .map((key) => deleteObject(bucket, key).catch(() => {}))
  );
}

export async function deleteContest(
  db: AppDb,
  bucket: R2Bucket,
  contestId: string
): Promise<void> {
  const [existing] = await db
    .select({ id: contests.id })
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const submissionKeys = await db
    .select({
      frontKey: contestSubmissions.frozenPreviewFrontKey,
      backKey: contestSubmissions.frozenPreviewBackKey,
    })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  await db.delete(contests).where(eq(contests.id, contestId));

  await Promise.all(
    submissionKeys
      .flatMap((row) => [row.frontKey, row.backKey])
      .filter(Boolean)
      .map((key) => deleteObject(bucket, key).catch(() => {}))
  );
}

/**
 * Snapshot principle: freezes config_json and clones immutable preview keys in R2
 * so later edits to the user's draft never mutate an active contest entry.
 */
export async function submitDesignToContest(
  db: AppDb,
  bucket: R2Bucket,
  contestId: string,
  userId: string,
  input: SubmitToContestInput,
  publicApiUrl = ''
): Promise<ContestSubmissionDTO> {
  const [contest] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contest) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  assertContestPhase(
    {
      submissionStart: contest.submissionStart,
      votingStart: contest.votingStart,
      votingEnd: contest.votingEnd,
    },
    'SUBMISSION'
  );

  const [design] = await db
    .select()
    .from(designs)
    .where(and(eq(designs.id, input.designId), eq(designs.userId, userId)))
    .limit(1);

  if (!design) {
    throw new DomainError(
      'DESIGN_NOT_FOUND',
      404,
      'Entwurf nicht gefunden oder gehört einem anderen Nutzer.'
    );
  }

  assertTemplateMatchesRule(contest.requiredTemplateId, design.templateId);

  if (!design.previewFrontKey || !design.previewBackKey) {
    throw new DomainError(
      'PREVIEW_REQUIRED',
      400,
      'Bitte speichere das Design im Editor zuerst mit Vorder- und Rückansicht.'
    );
  }

  const [alreadySubmitted] = await db
    .select({ id: contestSubmissions.id })
    .from(contestSubmissions)
    .where(and(eq(contestSubmissions.contestId, contestId), eq(contestSubmissions.userId, userId)))
    .limit(1);

  if (alreadySubmitted) {
    throw new DomainError(
      'ALREADY_SUBMITTED',
      409,
      'Du hast bereits ein Trikot in diesem Wettbewerb eingereicht.'
    );
  }

  const [frozenFrontKey, frozenBackKey] = await Promise.all([
    cloneSnapshotObject(bucket, design.previewFrontKey, contestId, 'front'),
    cloneSnapshotObject(bucket, design.previewBackKey, contestId, 'back'),
  ]);

  const [userRow] = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  try {
    const [created] = await db
      .insert(contestSubmissions)
      .values({
        id: crypto.randomUUID(),
        contestId,
        userId,
        sourceDesignId: design.id,
        title: input.title ?? design.title,
        frozenConfigJson: structuredClone(design.configJson),
        frozenPreviewFrontKey: frozenFrontKey,
        frozenPreviewBackKey: frozenBackKey,
        submittedAt: new Date().toISOString(),
      })
      .returning();

    return {
      id: created!.id,
      contestId: created!.contestId,
      userId: created!.userId,
      username: userRow?.username ?? 'unknown',
      sourceDesignId: created!.sourceDesignId,
      title: created!.title,
      frozenConfigJson: created!.frozenConfigJson,
      frozenPreviewFrontUrl: buildMediaUrl(created!.frozenPreviewFrontKey, publicApiUrl) ?? '',
      frozenPreviewBackUrl: buildMediaUrl(created!.frozenPreviewBackKey, publicApiUrl) ?? '',
      submittedAt: created!.submittedAt,
      hasVoted: false,
    };
  } catch (err: unknown) {
    await Promise.all([
      deleteObject(bucket, frozenFrontKey).catch(() => {}),
      deleteObject(bucket, frozenBackKey).catch(() => {}),
    ]);
    if (isUniqueConstraintError(err)) {
      throw new DomainError(
        'ALREADY_SUBMITTED',
        409,
        'Du hast bereits ein Trikot in diesem Wettbewerb eingereicht.'
      );
    }
    throw err;
  }
}

/**
 * Atomic voting in SQLite/D1 via conditional INSERT ... SELECT WHERE count < maxVotesPerUser.
 */
export async function castContestVote(
  db: AppDb,
  d1: D1Database,
  contestId: string,
  voterId: string,
  input: CastVoteInput
): Promise<{ votesUsed: number; maxVotes: number; rating?: VoteRating }> {
  const [contest] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contest) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  assertContestPhase(
    {
      submissionStart: contest.submissionStart,
      votingStart: contest.votingStart,
      votingEnd: contest.votingEnd,
    },
    'VOTING'
  );

  const [submission] = await db
    .select()
    .from(contestSubmissions)
    .where(
      and(
        eq(contestSubmissions.id, input.submissionId),
        eq(contestSubmissions.contestId, contestId)
      )
    )
    .limit(1);

  if (!submission) {
    throw new DomainError('SUBMISSION_NOT_FOUND', 404, 'Einreichung nicht gefunden.');
  }

  assertCanVoteOnSubmission({
    allowSelfVote: contest.allowSelfVote,
    submissionOwnerId: submission.userId,
    voterId,
  });

  const voteId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  if (input.rating) {
    const serverWeight = RATING_POINTS[input.rating];
    try {
      await db.insert(contestVotes).values({
        id: voteId,
        contestId,
        submissionId: input.submissionId,
        voterId,
        weight: serverWeight,
        createdAt,
      });
    } catch (err: unknown) {
      if (isUniqueConstraintError(err)) {
        throw new DomainError(
          'DUPLICATE_VOTE',
          409,
          'Du hast dieses Trikot bereits bewertet.'
        );
      }
      throw err;
    }

    const countRow = await d1
      .prepare('SELECT COUNT(*) AS count FROM contest_votes WHERE contest_id = ? AND voter_id = ?')
      .bind(contestId, voterId)
      .first<{ count: number }>();

    return {
      votesUsed: Number(countRow?.count ?? 1),
      maxVotes: contest.maxVotesPerUser,
      rating: input.rating,
    };
  }

  let changes = 0;
  try {
    const insertRes = await d1
      .prepare(
        `INSERT INTO contest_votes (id, contest_id, submission_id, voter_id, weight, created_at)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE (
           SELECT COUNT(*) FROM contest_votes
           WHERE contest_id = ? AND voter_id = ?
         ) < ?`
      )
      .bind(
        voteId,
        contestId,
        input.submissionId,
        voterId,
        1, // Server-side enforced single-vote weight regardless of client input
        createdAt,
        contestId,
        voterId,
        contest.maxVotesPerUser
      )
      .run();

    changes = Number(insertRes.meta?.changes ?? 0);
  } catch (err: unknown) {
    if (isUniqueConstraintError(err)) {
      throw new DomainError(
        'DUPLICATE_VOTE',
        409,
        'Du hast für dieses Trikot bereits abgestimmt.'
      );
    }
    throw err;
  }

  if (changes === 0) {
    throw new DomainError(
      'VOTE_LIMIT_EXCEEDED',
      409,
      `Maximale Stimmenanzahl (${contest.maxVotesPerUser}) für diesen Wettbewerb erreicht.`
    );
  }

  const countRow = await d1
    .prepare('SELECT COUNT(*) AS count FROM contest_votes WHERE contest_id = ? AND voter_id = ?')
    .bind(contestId, voterId)
    .first<{ count: number }>();

  return {
    votesUsed: Number(countRow?.count ?? 1),
    maxVotes: contest.maxVotesPerUser,
  };
}

export async function getContestLeaderboard(
  db: AppDb,
  contestId: string,
  publicApiUrl = ''
): Promise<{
  phase: ContestDTO['phase'];
  entries: LeaderboardEntryDTO[];
}> {
  const [contest] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contest) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const phase = getContestPhase({
    submissionStart: contest.submissionStart,
    votingStart: contest.votingStart,
    votingEnd: contest.votingEnd,
  });

  const rows = await db
    .select({
      submissionId: contestSubmissions.id,
      userId: contestSubmissions.userId,
      username: users.username,
      title: contestSubmissions.title,
      frozenPreviewFrontKey: contestSubmissions.frozenPreviewFrontKey,
      frozenPreviewBackKey: contestSubmissions.frozenPreviewBackKey,
      submittedAt: contestSubmissions.submittedAt,
      totalPoints: sql<number>`coalesce(sum(${contestVotes.weight}), 0)`,
      voteCount: sql<number>`count(${contestVotes.id})`,
      badCount: sql<number>`coalesce(sum(case when ${contestVotes.weight} = 1 then 1 else 0 end), 0)`,
      goodCount: sql<number>`coalesce(sum(case when ${contestVotes.weight} = 2 then 1 else 0 end), 0)`,
      superCount: sql<number>`coalesce(sum(case when ${contestVotes.weight} = 3 then 1 else 0 end), 0)`,
    })
    .from(contestSubmissions)
    .innerJoin(users, eq(contestSubmissions.userId, users.id))
    .leftJoin(contestVotes, eq(contestVotes.submissionId, contestSubmissions.id))
    .where(eq(contestSubmissions.contestId, contestId))
    .groupBy(contestSubmissions.id, users.username);

  const ranked = rankLeaderboard(
    rows.map((r) => ({
      submissionId: r.submissionId,
      userId: r.userId,
      username: r.username,
      title: r.title,
      frozenPreviewFrontUrl: buildMediaUrl(r.frozenPreviewFrontKey, publicApiUrl) ?? '',
      frozenPreviewBackUrl: buildMediaUrl(r.frozenPreviewBackKey, publicApiUrl) ?? '',
      totalPoints: Number(r.totalPoints),
      voteCount: Number(r.voteCount),
      ratingBreakdown: {
        bad: Number(r.badCount),
        good: Number(r.goodCount),
        super: Number(r.superCount),
      },
      submittedAt: r.submittedAt,
    }))
  );

  return {
    phase,
    entries: ranked,
  };
}

/**
 * Automatically imports every user's newest eligible design (with valid front & back snapshots)
 * into a contest by freezing configJson and cloning immutable previews into R2.
 */
export async function autoImportDesignsToContest(
  db: AppDb,
  bucket: R2Bucket,
  contestId: string,
  input: AutoImportContestInput = { scope: 'all' }
): Promise<{ addedCount: number; skippedCount: number; totalSubmissions: number }> {
  const [contest] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contest) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const existingRows = await db
    .select({ userId: contestSubmissions.userId })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));
  const submittedUsers = new Set(existingRows.map((r) => r.userId));

  const conditions = [
    isNotNull(designs.previewFrontKey),
    isNotNull(designs.previewBackKey),
    // Never import private drafts into public contests regardless of requested scope
    eq(designs.isPublic, true),
  ];
  if (input.scope === 'public') {
    conditions.push(eq(designs.isPublic, true));
  }
  if (contest.requiredTemplateId) {
    conditions.push(eq(designs.templateId, contest.requiredTemplateId));
  }

  const candidates = await db
    .select()
    .from(designs)
    .where(and(...conditions))
    .orderBy(desc(designs.updatedAt));

  let addedCount = 0;
  let skippedCount = 0;

  for (const d of candidates) {
    if (submittedUsers.has(d.userId)) {
      continue;
    }
    if (!d.previewFrontKey || !d.previewBackKey) {
      skippedCount++;
      continue;
    }
    submittedUsers.add(d.userId);

    let frozenFrontKey: string | null = null;
    let frozenBackKey: string | null = null;
    try {
      [frozenFrontKey, frozenBackKey] = await Promise.all([
        cloneSnapshotObject(bucket, d.previewFrontKey, contestId, 'front'),
        cloneSnapshotObject(bucket, d.previewBackKey, contestId, 'back'),
      ]);

      await db.insert(contestSubmissions).values({
        id: crypto.randomUUID(),
        contestId,
        userId: d.userId,
        sourceDesignId: d.id,
        title: d.title,
        frozenConfigJson: structuredClone(d.configJson),
        frozenPreviewFrontKey: frozenFrontKey,
        frozenPreviewBackKey: frozenBackKey,
        submittedAt: new Date().toISOString(),
      });
      addedCount++;
    } catch {
      if (frozenFrontKey) await deleteObject(bucket, frozenFrontKey).catch(() => {});
      if (frozenBackKey) await deleteObject(bucket, frozenBackKey).catch(() => {});
      skippedCount++;
    }
  }

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return {
    addedCount,
    skippedCount,
    totalSubmissions: Number(countRow?.count ?? 0),
  };
}

/**
 * Sets or clears the active synchronized Kahoot-style live spotlight countdown for a contest entry.
 */
export async function setContestSpotlight(
  db: AppDb,
  contestId: string,
  input: SpotlightContestInput,
  now: Date = new Date()
): Promise<{ contest: ContestDTO; serverNow: string }> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  let spotlightSubmissionId: string | null = null;
  let spotlightEndsAt: string | null = null;
  let spotlightDurationSec: number | null = null;

  if (input.submissionId) {
    const [sub] = await db
      .select({ id: contestSubmissions.id })
      .from(contestSubmissions)
      .where(
        and(
          eq(contestSubmissions.id, input.submissionId),
          eq(contestSubmissions.contestId, contestId)
        )
      )
      .limit(1);

    if (!sub) {
      throw new DomainError('SUBMISSION_NOT_FOUND', 404, 'Einreichung nicht gefunden.');
    }

    spotlightSubmissionId = sub.id;
    spotlightDurationSec = input.durationSec;
    spotlightEndsAt = new Date(now.getTime() + input.durationSec * 1000).toISOString();
  }

  const [updated] = await db
    .update(contests)
    .set({
      spotlightSubmissionId,
      spotlightEndsAt,
      spotlightDurationSec,
    })
    .where(eq(contests.id, contestId))
    .returning();

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return {
    contest: toContestDTO(updated!, Number(countRow?.count ?? 0), now),
    serverNow: now.toISOString(),
  };
}

/**
 * Sets or clears the synchronized live contest creation countdown (default 15 minutes = 900s).
 */
export async function setContestDesignTimer(
  db: AppDb,
  contestId: string,
  input: DesignTimerContestInput,
  now: Date = new Date()
): Promise<{ contest: ContestDTO; serverNow: string }> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const designDurationSec = input.durationSec;
  let designEndsAt: string | null = null;
  let submissionStart = existing.submissionStart;
  let votingStart = existing.votingStart;
  let votingEnd = existing.votingEnd;
  let clearReset = false;

  if (designDurationSec !== null) {
    const designEndMs = now.getTime() + designDurationSec * 1000;
    designEndsAt = new Date(designEndMs).toISOString();

    const currentPhase = getContestPhase(
      {
        submissionStart: existing.submissionStart,
        votingStart: existing.votingStart,
        votingEnd: existing.votingEnd,
      },
      now
    );

    if (currentPhase === 'UPCOMING' || currentPhase === 'SUBMISSION') {
      if (Date.parse(existing.submissionStart) > now.getTime()) {
        submissionStart = new Date(now.getTime() - 1000).toISOString();
      }
      votingStart = designEndsAt;
      const origVoteMs = Math.max(
        60 * 60 * 1000,
        Date.parse(existing.votingEnd) - Date.parse(existing.votingStart)
      );
      if (
        !Number.isFinite(Date.parse(existing.votingEnd)) ||
        Date.parse(existing.votingEnd) <= designEndMs + 60_000
      ) {
        votingEnd = new Date(designEndMs + origVoteMs).toISOString();
      }
      if (existing.tournamentJson && 'reset' in existing.tournamentJson) {
        clearReset = true;
      }
    }
  }

  const [updated] = await db
    .update(contests)
    .set({
      designEndsAt,
      designDurationSec,
      submissionStart,
      votingStart,
      votingEnd,
      ...(clearReset ? { tournamentJson: null } : {}),
    })
    .where(eq(contests.id, contestId))
    .returning();

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return {
    contest: toContestDTO(updated!, Number(countRow?.count ?? 0), now),
    serverNow: now.toISOString(),
  };
}

/**
 * Starts the 1-pass Showcase -> Winners & Losers Bracket tournament for a contest.
 * Automatically shifts an UPCOMING/SUBMISSION/CLOSED contest into active VOTING phase if needed.
 */
export async function startContestTournament(
  db: AppDb,
  contestId: string,
  input: TournamentActionInput = { durationSec: 30 },
  now: Date = new Date()
): Promise<{ contest: ContestDTO; serverNow: string }> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const subRows = await db
    .select({ id: contestSubmissions.id })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId))
    .orderBy(contestSubmissions.submittedAt);

  if (subRows.length < 2) {
    throw new DomainError(
      'NOT_ENOUGH_SUBMISSIONS',
      400,
      'Für das Turnier werden mindestens 2 Trikots im Wettbewerb benötigt.'
    );
  }

  const phase = getContestPhase(
    {
      submissionStart: existing.submissionStart,
      votingStart: existing.votingStart,
      votingEnd: existing.votingEnd,
    },
    now
  );

  let { submissionStart, votingStart, votingEnd } = existing;
  if (phase !== 'VOTING') {
    const voteStartMs = now.getTime() - 1000;
    const prevSubMs = new Date(existing.submissionStart).getTime();
    const prevEndMs = new Date(existing.votingEnd).getTime();
    submissionStart = new Date(Math.min(prevSubMs, voteStartMs - 60_000)).toISOString();
    votingStart = new Date(voteStartMs).toISOString();
    if (!Number.isFinite(prevEndMs) || prevEndMs <= now.getTime() + 60_000) {
      votingEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    }
  }

  await db.delete(contestBracketVotes).where(eq(contestBracketVotes.contestId, contestId));

  const state = createShowcaseTournament(subRows.map((s) => s.id));
  const firstId = state.showcaseQueue[0]!;
  const endsAt = new Date(now.getTime() + input.durationSec * 1000).toISOString();

  const clampRunningDesignTimer =
    existing.designEndsAt && Date.parse(existing.designEndsAt) > now.getTime()
      ? { designEndsAt: now.toISOString() }
      : {};

  const [updated] = await db
    .update(contests)
    .set({
      submissionStart,
      votingStart,
      votingEnd,
      ...clampRunningDesignTimer,
      tournamentJson: state,
      spotlightSubmissionId: firstId,
      spotlightDurationSec: input.durationSec,
      spotlightEndsAt: endsAt,
    })
    .where(eq(contests.id, contestId))
    .returning();

  return {
    contest: toContestDTO(updated!, subRows.length, now, state),
    serverNow: now.toISOString(),
  };
}

/**
 * Advances the tournament strictly 1 pass through showcase jerseys, then transitions to
 * Winners & Losers Brackets and resolves 1v1 duels until both bracket champions are crowned.
 */
export async function advanceContestTournament(
  db: AppDb,
  contestId: string,
  input: TournamentActionInput = { durationSec: 30 },
  now: Date = new Date()
): Promise<{ contest: ContestDTO; serverNow: string }> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  const current = asActiveTournament(existing.tournamentJson);
  if (!current) {
    throw new DomainError('NO_ACTIVE_TOURNAMENT', 409, 'Kein aktives Turnier gestartet.');
  }

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));
  const submissionCount = Number(countRow?.count ?? 0);

  if (current.stage === 'SHOWCASE') {
    const nextIdx = current.showcaseIndex + 1;
    if (nextIdx < current.showcaseQueue.length) {
      const nextState: ContestTournamentState = { ...current, showcaseIndex: nextIdx };
      const endsAt = new Date(now.getTime() + input.durationSec * 1000).toISOString();
      const [updated] = await db
        .update(contests)
        .set({
          tournamentJson: nextState,
          spotlightSubmissionId: current.showcaseQueue[nextIdx]!,
          spotlightDurationSec: input.durationSec,
          spotlightEndsAt: endsAt,
        })
        .where(eq(contests.id, contestId))
        .returning();

      return {
        contest: toContestDTO(updated!, submissionCount, now, nextState),
        serverNow: now.toISOString(),
      };
    }

    // 1 pass complete -> rank showcase results & split into Winners + Losers Brackets
    const { entries } = await getContestLeaderboard(db, contestId);
    const rankedIds =
      entries.length >= 2 ? entries.map((e) => e.submissionId) : current.showcaseQueue;
    const split = buildSplitBrackets(rankedIds);
    const firstMatch = pickNextPlayableMatch(split.matches);
    const endsAt = firstMatch
      ? new Date(now.getTime() + input.durationSec * 1000).toISOString()
      : null;

    const bracketState: ContestTournamentState = {
      ...current,
      stage: firstMatch ? 'BRACKET' : 'FINISHED',
      showcaseIndex: current.showcaseQueue.length,
      matches: split.matches,
      activeMatchId: firstMatch ? firstMatch.id : null,
      activeMatchEndsAt: endsAt,
      activeMatchDurationSec: firstMatch ? input.durationSec : null,
      winnersChampionId: split.winnersChampionId,
      losersChampionId: split.losersChampionId,
    };

    const [updated] = await db
      .update(contests)
      .set({
        tournamentJson: bracketState,
        spotlightSubmissionId: null,
        spotlightDurationSec: null,
        spotlightEndsAt: null,
      })
      .where(eq(contests.id, contestId))
      .returning();

    return {
      contest: toContestDTO(updated!, submissionCount, now, bracketState),
      serverNow: now.toISOString(),
    };
  }

  if (current.stage === 'BRACKET') {
    if (!current.activeMatchId) {
      throw new DomainError('NO_ACTIVE_MATCH', 409, 'Kein aktives Bracket-Duell vorhanden.');
    }

    const activeMatch = current.matches.find((m) => m.id === current.activeMatchId);
    if (!activeMatch) {
      throw new DomainError('NO_ACTIVE_MATCH', 409, 'Aktives Bracket-Duell nicht gefunden.');
    }

    const voteRows = await db
      .select({ chosenSubmissionId: contestBracketVotes.chosenSubmissionId })
      .from(contestBracketVotes)
      .where(
        and(
          eq(contestBracketVotes.contestId, contestId),
          eq(contestBracketVotes.matchId, activeMatch.id)
        )
      );

    const votesA = voteRows.filter((v) => v.chosenSubmissionId === activeMatch.submissionAId).length;
    const votesB = voteRows.filter((v) => v.chosenSubmissionId === activeMatch.submissionBId).length;

    let nextState = resolveBracketMatch(current, activeMatch.id, votesA, votesB);
    if (nextState.stage === 'BRACKET' && nextState.activeMatchId) {
      nextState = {
        ...nextState,
        activeMatchDurationSec: input.durationSec,
        activeMatchEndsAt: new Date(now.getTime() + input.durationSec * 1000).toISOString(),
      };
    }

    const [updated] = await db
      .update(contests)
      .set({ tournamentJson: nextState })
      .where(eq(contests.id, contestId))
      .returning();

    const allBracketVotes = await db
      .select({
        matchId: contestBracketVotes.matchId,
        voterId: contestBracketVotes.voterId,
        chosenSubmissionId: contestBracketVotes.chosenSubmissionId,
      })
      .from(contestBracketVotes)
      .where(eq(contestBracketVotes.contestId, contestId));

    return {
      contest: toContestDTO(
        updated!,
        submissionCount,
        now,
        hydrateTournamentMatches(nextState, allBracketVotes)
      ),
      serverNow: now.toISOString(),
    };
  }

  throw new DomainError('TOURNAMENT_FINISHED', 409, 'Das Turnier ist bereits beendet.');
}

export async function resetContestTournament(
  db: AppDb,
  contestId: string,
  now: Date = new Date()
): Promise<{ contest: ContestDTO; serverNow: string }> {
  const [existing] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!existing) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  await db.delete(contestBracketVotes).where(eq(contestBracketVotes.contestId, contestId));

  const [updated] = await db
    .update(contests)
    .set({
      tournamentJson: { reset: true },
      spotlightSubmissionId: null,
      spotlightDurationSec: null,
      spotlightEndsAt: null,
    })
    .where(eq(contests.id, contestId))
    .returning();

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return {
    contest: toContestDTO(updated!, Number(countRow?.count ?? 0), now, null),
    serverNow: now.toISOString(),
  };
}

export async function castBracketVote(
  db: AppDb,
  d1: D1Database,
  contestId: string,
  voterId: string,
  input: CastBracketVoteInput
): Promise<{ matchId: string; votesA: number; votesB: number; chosenSubmissionId: string }> {
  const [contest] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contest) {
    throw new DomainError('CONTEST_NOT_FOUND', 404, 'Wettbewerb nicht gefunden.');
  }

  assertContestPhase(
    {
      submissionStart: contest.submissionStart,
      votingStart: contest.votingStart,
      votingEnd: contest.votingEnd,
    },
    'VOTING'
  );

  const tournament = asActiveTournament(contest.tournamentJson);
  if (!tournament || tournament.stage !== 'BRACKET' || tournament.activeMatchId !== input.matchId) {
    throw new DomainError('NO_ACTIVE_MATCH', 409, 'Dieses Bracket-Duell ist aktuell nicht aktiv.');
  }

  const activeMatch = tournament.matches.find((m) => m.id === input.matchId);
  if (!activeMatch || !activeMatch.submissionAId || !activeMatch.submissionBId || activeMatch.winnerId) {
    throw new DomainError('NO_ACTIVE_MATCH', 409, 'Bracket-Duell ist nicht mehr offen.');
  }

  if (
    input.submissionId !== activeMatch.submissionAId &&
    input.submissionId !== activeMatch.submissionBId
  ) {
    throw new DomainError('INVALID_MATCH_SUBMISSION', 400, 'Trikot gehört nicht zu diesem Duell.');
  }

  const [chosenSub] = await db
    .select({ userId: contestSubmissions.userId })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.id, input.submissionId))
    .limit(1);

  if (!chosenSub) {
    throw new DomainError('SUBMISSION_NOT_FOUND', 404, 'Einreichung nicht gefunden.');
  }

  assertCanVoteOnSubmission({
    allowSelfVote: contest.allowSelfVote,
    submissionOwnerId: chosenSub.userId,
    voterId,
  });

  const voteId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await d1
    .prepare(
      `INSERT INTO contest_bracket_votes (id, contest_id, match_id, voter_id, chosen_submission_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(contest_id, match_id, voter_id)
       DO UPDATE SET chosen_submission_id = excluded.chosen_submission_id, created_at = excluded.created_at`
    )
    .bind(voteId, contestId, input.matchId, voterId, input.submissionId, createdAt)
    .run();

  const rows = await db
    .select({ chosenSubmissionId: contestBracketVotes.chosenSubmissionId })
    .from(contestBracketVotes)
    .where(
      and(
        eq(contestBracketVotes.contestId, contestId),
        eq(contestBracketVotes.matchId, input.matchId)
      )
    );

  return {
    matchId: input.matchId,
    votesA: rows.filter((r) => r.chosenSubmissionId === activeMatch.submissionAId).length,
    votesB: rows.filter((r) => r.chosenSubmissionId === activeMatch.submissionBId).length,
    chosenSubmissionId: input.submissionId,
  };
}

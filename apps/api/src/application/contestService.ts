import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import {
  getContestPhase,
  type AutoImportContestInput,
  type CastVoteInput,
  type ContestDTO,
  type ContestSubmissionDTO,
  type CreateContestInput,
  type DesignTimerContestInput,
  type LeaderboardEntryDTO,
  type SpotlightContestInput,
  type StartContestInput,
  type SubmitToContestInput,
  type UpdateContestInput,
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
  contests,
  contestSubmissions,
  contestVotes,
  designs,
  users,
} from '../infrastructure/db/schema.js';
import {
  buildMediaUrl,
  deleteObject,
  getObject,
  uploadObject,
} from '../infrastructure/storage/r2Storage.js';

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

function toContestDTO(
  row: typeof contests.$inferSelect,
  submissionCount: number,
  now: Date = new Date()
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
  };
}

async function cloneSnapshotObject(
  bucket: R2Bucket,
  sourceKey: string,
  contestId: string,
  side: 'front' | 'back'
): Promise<string> {
  const sourceObj = await getObject(bucket, sourceKey);
  if (!sourceObj) {
    throw new DomainError(
      'PREVIEW_REQUIRED',
      400,
      'Vorschaubild im Speicher nicht gefunden. Bitte Design erneut speichern.'
    );
  }
  const ext = sourceKey.endsWith('.png') ? 'png' : 'webp';
  const frozenKey = `contests/${contestId}/frozen-${crypto.randomUUID()}-${side}.${ext}`;
  const body = await sourceObj.arrayBuffer();
  if (body.byteLength === 0) {
    throw new DomainError(
      'PREVIEW_REQUIRED',
      400,
      'Vorschaubild ist leer. Bitte Design im Editor erneut speichern.'
    );
  }
  await uploadObject(bucket, {
    key: frozenKey,
    body,
    contentType: sourceObj.httpMetadata?.contentType ?? (ext === 'png' ? 'image/png' : 'image/webp'),
  });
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
  if (requesterId) {
    const myVotes = await db
      .select({ submissionId: contestVotes.submissionId })
      .from(contestVotes)
      .where(
        and(
          eq(contestVotes.contestId, contestId),
          eq(contestVotes.voterId, requesterId)
        )
      );
    for (const v of myVotes) {
      votedSet.add(v.submissionId);
    }
  }

  const mySubmission = requesterId
    ? submissionRows.find((s) => s.submission.userId === requesterId)?.submission.id ?? null
    : null;

  return {
    contest: toContestDTO(contestRow, submissionRows.length),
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
    })),
    myVotesUsed: votedSet.size,
    mySubmissionId: mySubmission,
    serverNow: new Date().toISOString(),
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

  const [updated] = await db
    .update(contests)
    .set({ submissionStart, votingStart, votingEnd })
    .where(eq(contests.id, contestId))
    .returning();

  const [countRow] = await db
    .select({ count: sql<number>`count(${contestSubmissions.id})` })
    .from(contestSubmissions)
    .where(eq(contestSubmissions.contestId, contestId));

  return toContestDTO(updated!, Number(countRow?.count ?? 0), now);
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
): Promise<{ votesUsed: number; maxVotes: number }> {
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

  const conditions = [isNotNull(designs.previewFrontKey), isNotNull(designs.previewBackKey)];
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
  const designEndsAt =
    designDurationSec !== null
      ? new Date(now.getTime() + designDurationSec * 1000).toISOString()
      : null;

  const [updated] = await db
    .update(contests)
    .set({
      designEndsAt,
      designDurationSec,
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

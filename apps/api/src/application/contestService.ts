import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  getContestPhase,
  type CastVoteInput,
  type ContestDTO,
  type ContestSubmissionDTO,
  type CreateContestInput,
  type LeaderboardEntryDTO,
  type SubmitToContestInput,
} from '@trikot-bee/shared';
import {
  assertCanVoteOnSubmission,
  assertContestPhase,
  assertTemplateMatchesRule,
  rankLeaderboard,
} from '../domain/contestRules.js';
import { DomainError } from '../domain/errors.js';
import { db } from '../infrastructure/db/index.js';
import {
  contests,
  contestSubmissions,
  contestVotes,
  designs,
  users,
} from '../infrastructure/db/schema.js';
import {
  buildMediaUrl,
  getObjectStream,
  uploadObject,
} from '../infrastructure/storage/s3Client.js';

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
    submissionStart: row.submissionStart.toISOString(),
    votingStart: row.votingStart.toISOString(),
    votingEnd: row.votingEnd.toISOString(),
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
  };
}

async function cloneSnapshotObject(sourceKey: string, contestId: string, side: 'front' | 'back'): Promise<string> {
  const frozenKey = `contests/${contestId}/frozen-${crypto.randomUUID()}-${side}.webp`;
  const streamObj = await getObjectStream(sourceKey);
  const chunks: Buffer[] = [];
  for await (const chunk of streamObj.body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  await uploadObject({
    key: frozenKey,
    body: Buffer.concat(chunks),
    contentType: 'image/webp',
  });
  return frozenKey;
}

export async function listContests(): Promise<ContestDTO[]> {
  const now = new Date();
  const rows = await db
    .select({
      contest: contests,
      submissionCount: sql<number>`count(${contestSubmissions.id})::int`,
    })
    .from(contests)
    .leftJoin(contestSubmissions, eq(contestSubmissions.contestId, contests.id))
    .groupBy(contests.id)
    .orderBy(desc(contests.submissionStart));

  return rows.map((r) => toContestDTO(r.contest, r.submissionCount, now));
}

export async function getContestDetail(
  contestId: string,
  requesterId?: string
): Promise<{
  contest: ContestDTO;
  submissions: ContestSubmissionDTO[];
  myVotesUsed: number;
  mySubmissionId: string | null;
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
      frozenPreviewFrontUrl: buildMediaUrl(r.submission.frozenPreviewFrontKey) ?? '',
      frozenPreviewBackUrl: buildMediaUrl(r.submission.frozenPreviewBackKey) ?? '',
      submittedAt: r.submission.submittedAt.toISOString(),
      hasVoted: requesterId ? votedSet.has(r.submission.id) : false,
    })),
    myVotesUsed: votedSet.size,
    mySubmissionId: mySubmission,
  };
}

export async function createContest(
  creatorId: string,
  input: CreateContestInput
): Promise<ContestDTO> {
  const [created] = await db
    .insert(contests)
    .values({
      createdBy: creatorId,
      title: input.title,
      description: input.description,
      requiredTemplateId: input.requiredTemplateId ?? null,
      submissionStart: new Date(input.submissionStart),
      votingStart: new Date(input.votingStart),
      votingEnd: new Date(input.votingEnd),
      maxVotesPerUser: input.maxVotesPerUser,
      allowSelfVote: input.allowSelfVote,
    })
    .returning();

  return toContestDTO(created!, 0);
}

/**
 * Snapshot principle: freezes config_json and renders immutable snapshot keys in MinIO
 * so later edits to the user's draft never mutate an active contest entry.
 */
export async function submitDesignToContest(
  contestId: string,
  userId: string,
  input: SubmitToContestInput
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

  // Clone snapshot objects to immutable contest keys
  const [frozenFrontKey, frozenBackKey] = await Promise.all([
    cloneSnapshotObject(design.previewFrontKey, contestId, 'front'),
    cloneSnapshotObject(design.previewBackKey, contestId, 'back'),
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
        contestId,
        userId,
        sourceDesignId: design.id,
        title: input.title ?? design.title,
        frozenConfigJson: structuredClone(design.configJson),
        frozenPreviewFrontKey: frozenFrontKey,
        frozenPreviewBackKey: frozenBackKey,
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
      frozenPreviewFrontUrl: buildMediaUrl(created!.frozenPreviewFrontKey) ?? '',
      frozenPreviewBackUrl: buildMediaUrl(created!.frozenPreviewBackKey) ?? '',
      submittedAt: created!.submittedAt.toISOString(),
      hasVoted: false,
    };
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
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
 * Race-condition-safe voting inside a PostgreSQL transaction using
 * pg_advisory_xact_lock per (contest_id, voter_id).
 */
export async function castContestVote(
  contestId: string,
  voterId: string,
  input: CastVoteInput
): Promise<{ votesUsed: number; maxVotes: number }> {
  return db.transaction(async (tx) => {
    // Serialize concurrent vote requests for the same voter in the same contest
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${contestId} || ':' || ${voterId}))`
    );

    const [contest] = await tx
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

    const [submission] = await tx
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

    const [countRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(contestVotes)
      .where(
        and(
          eq(contestVotes.contestId, contestId),
          eq(contestVotes.voterId, voterId)
        )
      );

    const currentVotes = countRow?.count ?? 0;
    if (currentVotes >= contest.maxVotesPerUser) {
      throw new DomainError(
        'VOTE_LIMIT_EXCEEDED',
        409,
        `Maximale Stimmenanzahl (${contest.maxVotesPerUser}) für diesen Wettbewerb erreicht.`
      );
    }

    try {
      await tx.insert(contestVotes).values({
        contestId,
        submissionId: input.submissionId,
        voterId,
        weight: input.weight,
      });
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        throw new DomainError(
          'DUPLICATE_VOTE',
          409,
          'Du hast für dieses Trikot bereits abgestimmt.'
        );
      }
      throw err;
    }

    return {
      votesUsed: currentVotes + 1,
      maxVotes: contest.maxVotesPerUser,
    };
  });
}

export async function getContestLeaderboard(
  contestId: string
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
      totalPoints: sql<number>`coalesce(sum(${contestVotes.weight}), 0)::int`,
      voteCount: sql<number>`count(${contestVotes.id})::int`,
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
      frozenPreviewFrontUrl: buildMediaUrl(r.frozenPreviewFrontKey) ?? '',
      frozenPreviewBackUrl: buildMediaUrl(r.frozenPreviewBackKey) ?? '',
      totalPoints: r.totalPoints,
      voteCount: r.voteCount,
      submittedAt: r.submittedAt.toISOString(),
    }))
  );

  return {
    phase,
    entries: ranked,
  };
}

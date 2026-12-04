export type ContestPhase = 'UPCOMING' | 'SUBMISSION' | 'VOTING' | 'CLOSED';

export interface ContestTimestamps {
  submissionStart: Date | string;
  votingStart: Date | string;
  votingEnd: Date | string;
}

/**
 * Deterministic contest phase calculation from timestamps and current time.
 * Never stored redundantly in the database to avoid stale status drift.
 */
export function getContestPhase(
  contest: ContestTimestamps,
  now: Date = new Date()
): ContestPhase {
  const subStart =
    contest.submissionStart instanceof Date
      ? contest.submissionStart
      : new Date(contest.submissionStart);
  const voteStart =
    contest.votingStart instanceof Date
      ? contest.votingStart
      : new Date(contest.votingStart);
  const voteEnd =
    contest.votingEnd instanceof Date
      ? contest.votingEnd
      : new Date(contest.votingEnd);

  if (now < subStart) return 'UPCOMING';
  if (now < voteStart) return 'SUBMISSION';
  if (now < voteEnd) return 'VOTING';
  return 'CLOSED';
}

export interface RankedSubmissionInput {
  submissionId: string;
  totalPoints: number;
  voteCount: number;
  submittedAt: Date | string;
}

/**
 * Deterministic leaderboard comparator:
 * 1. Higher total weighted points wins
 * 2. Higher raw vote count wins
 * 3. Tie-breaker: earlier submission timestamp wins
 */
export function compareLeaderboardEntries(
  a: RankedSubmissionInput,
  b: RankedSubmissionInput
): number {
  if (b.totalPoints !== a.totalPoints) {
    return b.totalPoints - a.totalPoints;
  }
  if (b.voteCount !== a.voteCount) {
    return b.voteCount - a.voteCount;
  }
  const timeA = new Date(a.submittedAt).getTime();
  const timeB = new Date(b.submittedAt).getTime();
  if (timeA !== timeB) {
    return timeA - timeB;
  }
  return a.submissionId.localeCompare(b.submissionId);
}

import {
  compareLeaderboardEntries,
  getContestPhase,
  type ContestPhase,
  type ContestTimestamps,
  type RankedSubmissionInput,
} from '@trikot-bee/shared';
import { DomainError } from './errors.js';

export function assertContestPhase(
  contest: ContestTimestamps,
  expected: ContestPhase,
  now: Date = new Date()
): void {
  const actual = getContestPhase(contest, now);
  if (actual !== expected) {
    throw new DomainError(
      'INVALID_CONTEST_PHASE',
      409,
      `Aktion erfordert Phase ${expected}, aktueller Status ist jedoch ${actual}.`
    );
  }
}

export function assertTemplateMatchesRule(
  requiredTemplateId: string | null,
  designTemplateId: string
): void {
  if (requiredTemplateId && requiredTemplateId !== designTemplateId) {
    throw new DomainError(
      'TEMPLATE_MISMATCH',
      400,
      'Dieser Wettbewerb erfordert ein bestimmtes Trikot-Template.'
    );
  }
}

export function assertCanVoteOnSubmission(params: {
  allowSelfVote: boolean;
  submissionOwnerId: string;
  voterId: string;
}): void {
  if (!params.allowSelfVote && params.submissionOwnerId === params.voterId) {
    throw new DomainError(
      'SELF_VOTE_FORBIDDEN',
      403,
      'Eigenstimmen sind in diesem Wettbewerb nicht erlaubt.'
    );
  }
}

export function rankLeaderboard<T extends RankedSubmissionInput>(entries: T[]): Array<T & { rank: number }> {
  const sorted = [...entries].sort(compareLeaderboardEntries);
  return sorted.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}

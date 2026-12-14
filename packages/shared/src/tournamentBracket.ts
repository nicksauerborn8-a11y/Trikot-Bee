export type VoteRating = 'bad' | 'good' | 'super';

export const RATING_POINTS: Record<VoteRating, 1 | 2 | 3> = {
  bad: 1,
  good: 2,
  super: 3,
};

export type TournamentStage = 'SHOWCASE' | 'BRACKET' | 'FINISHED';
export type BracketSide = 'winners' | 'losers';

export interface BracketMatch {
  id: string;
  side: BracketSide;
  round: number;
  matchIndex: number;
  submissionAId: string | null;
  submissionBId: string | null;
  winnerId: string | null;
  votesA: number;
  votesB: number;
  myVoteSubmissionId?: string | null;
}

export interface ContestTournamentState {
  stage: TournamentStage;
  showcaseQueue: string[];
  showcaseIndex: number;
  matches: BracketMatch[];
  activeMatchId: string | null;
  activeMatchEndsAt: string | null;
  activeMatchDurationSec: number | null;
  winnersChampionId: string | null;
  losersChampionId: string | null;
}

export function createShowcaseTournament(submissionIds: string[]): ContestTournamentState {
  if (submissionIds.length < 2) {
    throw new Error('Für ein Turnier werden mindestens 2 Trikots benötigt.');
  }
  return {
    stage: 'SHOWCASE',
    showcaseQueue: [...submissionIds],
    showcaseIndex: 0,
    matches: [],
    activeMatchId: null,
    activeMatchEndsAt: null,
    activeMatchDurationSec: null,
    winnersChampionId: null,
    losersChampionId: null,
  };
}

function buildSeedOrder(size: number): number[] {
  let order = [0, 1];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize - 1 - seed);
    }
    order = expanded;
  }
  return order;
}

function propagateWinnerToParent(
  matches: BracketMatch[],
  completed: BracketMatch,
  winnerId: string
): void {
  const parent = matches.find(
    (m) =>
      m.side === completed.side &&
      m.round === completed.round + 1 &&
      m.matchIndex === Math.floor(completed.matchIndex / 2)
  );
  if (!parent) return;

  if (completed.matchIndex % 2 === 0) {
    parent.submissionAId = winnerId;
  } else {
    parent.submissionBId = winnerId;
  }
}

function buildSingleBracket(
  side: BracketSide,
  seeds: string[]
): { matches: BracketMatch[]; championId: string | null } {
  if (seeds.length === 0) {
    return { matches: [], championId: null };
  }
  if (seeds.length === 1) {
    return { matches: [], championId: seeds[0]! };
  }

  let size = 2;
  while (size < seeds.length) size *= 2;
  const totalRounds = Math.log2(size);
  const seedOrder = buildSeedOrder(size);
  const matches: BracketMatch[] = [];

  for (let round = 1; round <= totalRounds; round++) {
    const matchCount = size / Math.pow(2, round);
    for (let matchIndex = 0; matchIndex < matchCount; matchIndex++) {
      const submissionAId = round === 1 ? seeds[seedOrder[matchIndex * 2]!] ?? null : null;
      const submissionBId = round === 1 ? seeds[seedOrder[matchIndex * 2 + 1]!] ?? null : null;
      matches.push({
        id: `${side}-r${round}-m${matchIndex}`,
        side,
        round,
        matchIndex,
        submissionAId,
        submissionBId,
        winnerId: null,
        votesA: 0,
        votesB: 0,
      });
    }
  }

  // Resolve automatic round-1 BYEs immediately into round 2
  for (const m of matches) {
    if (m.round === 1 && m.submissionAId && !m.submissionBId) {
      m.winnerId = m.submissionAId;
      propagateWinnerToParent(matches, m, m.winnerId);
    }
  }

  return { matches, championId: null };
}

/**
 * Splits ranked submissions (best -> worst) into a Top Winners Bracket and Bottom Losers Bracket.
 */
export function buildSplitBrackets(rankedSubmissionIds: string[]): {
  matches: BracketMatch[];
  winnersChampionId: string | null;
  losersChampionId: string | null;
} {
  if (rankedSubmissionIds.length < 2) {
    throw new Error('Mindestens 2 Trikots erforderlich.');
  }

  const split = rankedSubmissionIds.length === 2 ? 2 : Math.ceil(rankedSubmissionIds.length / 2);
  const winners = buildSingleBracket('winners', rankedSubmissionIds.slice(0, split));
  const losers = buildSingleBracket('losers', rankedSubmissionIds.slice(split));

  return {
    matches: [...losers.matches, ...winners.matches],
    winnersChampionId: winners.championId,
    losersChampionId: losers.championId,
  };
}

/**
 * Picks the next unfinished 1v1 match, running losers matches before winners in the same round
 * so the Winners Bracket Final is always the grand finale.
 */
export function pickNextPlayableMatch(matches: BracketMatch[]): BracketMatch | null {
  const playable = matches.filter(
    (m) => m.submissionAId !== null && m.submissionBId !== null && m.winnerId === null
  );
  if (playable.length === 0) return null;

  playable.sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    if (a.side !== b.side) return a.side === 'losers' ? -1 : 1;
    return a.matchIndex - b.matchIndex;
  });
  return playable[0] ?? null;
}

/**
 * Resolves a playable 1v1 match (ties break to submissionAId = higher showcase seed),
 * advances the winner, updates bracket champions, and selects the next playable duel.
 */
export function resolveBracketMatch(
  state: ContestTournamentState,
  matchId: string,
  votesA: number,
  votesB: number
): ContestTournamentState {
  const matches = state.matches.map((m) => ({ ...m }));
  const target = matches.find((m) => m.id === matchId);
  if (!target || !target.submissionAId || !target.submissionBId || target.winnerId) {
    throw new Error('Aktives Duell nicht gefunden oder bereits entschieden.');
  }

  const winnerId = votesA >= votesB ? target.submissionAId : target.submissionBId;
  target.votesA = votesA;
  target.votesB = votesB;
  target.winnerId = winnerId;

  const hasParent = matches.some(
    (m) =>
      m.side === target.side &&
      m.round === target.round + 1 &&
      m.matchIndex === Math.floor(target.matchIndex / 2)
  );

  let winnersChampionId = state.winnersChampionId;
  let losersChampionId = state.losersChampionId;
  if (hasParent) {
    propagateWinnerToParent(matches, target, winnerId);
  } else if (target.side === 'winners') {
    winnersChampionId = winnerId;
  } else {
    losersChampionId = winnerId;
  }

  const nextMatch = pickNextPlayableMatch(matches);
  return {
    ...state,
    stage: nextMatch ? 'BRACKET' : 'FINISHED',
    matches,
    activeMatchId: nextMatch ? nextMatch.id : null,
    activeMatchEndsAt: nextMatch ? state.activeMatchEndsAt : null,
    activeMatchDurationSec: nextMatch ? state.activeMatchDurationSec : null,
    winnersChampionId,
    losersChampionId,
  };
}

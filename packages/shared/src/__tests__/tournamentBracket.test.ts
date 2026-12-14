import { describe, expect, it } from 'vitest';
import {
  RATING_POINTS,
  buildSplitBrackets,
  createShowcaseTournament,
  pickNextPlayableMatch,
  resolveBracketMatch,
  type ContestTournamentState,
} from '../tournamentBracket.js';

describe('tournamentBracket', () => {
  it('defines progressive festive rating points (bad=1, good=2, super=3)', () => {
    expect(RATING_POINTS).toEqual({ bad: 1, good: 2, super: 3 });
  });

  it('initializes 1-pass showcase tournament requiring at least 2 submissions', () => {
    expect(() => createShowcaseTournament(['only-one'])).toThrow();
    const state = createShowcaseTournament(['s1', 's2', 's3']);
    expect(state.stage).toBe('SHOWCASE');
    expect(state.showcaseQueue).toEqual(['s1', 's2', 's3']);
    expect(state.showcaseIndex).toBe(0);
    expect(state.matches).toEqual([]);
    expect(state.activeMatchId).toBeNull();
  });

  it('splits ranked submissions cleanly into winners & losers brackets for N=2, 3, 4, 5, 6, 8', () => {
    const b2 = buildSplitBrackets(['a', 'b']);
    expect(b2.matches).toHaveLength(1);
    expect(b2.matches[0]?.side).toBe('winners');
    expect(b2.losersChampionId).toBeNull();

    const b3 = buildSplitBrackets(['a', 'b', 'c']);
    const b3Playable = b3.matches.filter((m) => m.submissionAId && m.submissionBId);
    expect(b3Playable).toHaveLength(1);
    expect(b3Playable[0]?.side).toBe('winners');
    expect(b3.losersChampionId).toBe('c');

    const b4 = buildSplitBrackets(['a', 'b', 'c', 'd']);
    const b4Winners = b4.matches.filter((m) => m.side === 'winners');
    const b4Losers = b4.matches.filter((m) => m.side === 'losers');
    expect(b4Winners).toHaveLength(1);
    expect(b4Winners[0]?.submissionAId).toBe('a');
    expect(b4Winners[0]?.submissionBId).toBe('b');
    expect(b4Losers).toHaveLength(1);
    expect(b4Losers[0]?.submissionAId).toBe('c');
    expect(b4Losers[0]?.submissionBId).toBe('d');

    const b5 = buildSplitBrackets(['s1', 's2', 's3', 's4', 's5']);
    // Top 3 in winners -> 1 BYE (#1) + 1 semi (#2 vs #3) + final (#1 vs winner)
    const b5WinnersR1 = b5.matches.filter((m) => m.side === 'winners' && m.round === 1);
    expect(b5WinnersR1.some((m) => m.winnerId === 's1')).toBe(true);
    const b5WinnersR2 = b5.matches.find((m) => m.side === 'winners' && m.round === 2);
    expect(b5WinnersR2?.submissionAId).toBe('s1');
    expect(b5WinnersR2?.submissionBId).toBeNull();

    const b6 = buildSplitBrackets(['s1', 's2', 's3', 's4', 's5', 's6']);
    expect(b6.matches.filter((m) => m.side === 'winners' && !m.winnerId)).toHaveLength(2);
    expect(b6.matches.filter((m) => m.side === 'losers' && !m.winnerId)).toHaveLength(2);

    const b8 = buildSplitBrackets(['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']);
    expect(b8.matches.filter((m) => m.side === 'winners')).toHaveLength(3);
    expect(b8.matches.filter((m) => m.side === 'losers')).toHaveLength(3);
  });

  it('orders losers bracket matches before winners bracket in the same round so winners final is last', () => {
    const { matches } = buildSplitBrackets(['w1', 'w2', 'l1', 'l2']);
    const first = pickNextPlayableMatch(matches);
    expect(first?.side).toBe('losers');
    expect(first?.submissionAId).toBe('l1');
    expect(first?.submissionBId).toBe('l2');
  });

  it('resolves a 4-jersey split bracket cleanly to both champions, tying to higher seed (slot A)', () => {
    const base = createShowcaseTournament(['w1', 'w2', 'l1', 'l2']);
    const split = buildSplitBrackets(['w1', 'w2', 'l1', 'l2']);
    const first = pickNextPlayableMatch(split.matches)!;
    let state: ContestTournamentState = {
      ...base,
      stage: 'BRACKET',
      showcaseIndex: 4,
      matches: split.matches,
      activeMatchId: first.id,
      winnersChampionId: split.winnersChampionId,
      losersChampionId: split.losersChampionId,
    };

    // Match 1 (Losers): Tie 2-2 goes to slot A (l1)
    state = resolveBracketMatch(state, first.id, 2, 2);
    expect(state.stage).toBe('BRACKET');
    expect(state.losersChampionId).toBe('l1');
    expect(state.activeMatchId).toBe('winners-r1-m0');

    // Match 2 (Winners Final): w2 upsets w1 (5-3)
    state = resolveBracketMatch(state, state.activeMatchId!, 3, 5);
    expect(state.stage).toBe('FINISHED');
    expect(state.activeMatchId).toBeNull();
    expect(state.losersChampionId).toBe('l1');
    expect(state.winnersChampionId).toBe('w2');
  });

  it('propagates 8-jersey round-1 winners properly into round-2 finals', () => {
    const split = buildSplitBrackets(['w1', 'w2', 'w3', 'w4', 'l1', 'l2', 'l3', 'l4']);
    let state: ContestTournamentState = {
      ...createShowcaseTournament(['w1', 'w2', 'w3', 'w4', 'l1', 'l2', 'l3', 'l4']),
      stage: 'BRACKET',
      showcaseIndex: 8,
      matches: split.matches,
      activeMatchId: pickNextPlayableMatch(split.matches)!.id,
      winnersChampionId: null,
      losersChampionId: null,
    };

    // Play all remaining matches deterministically: slot B always wins
    let guard = 0;
    while (state.stage === 'BRACKET' && state.activeMatchId && guard < 10) {
      state = resolveBracketMatch(state, state.activeMatchId, 1, 4);
      guard++;
    }
    expect(guard).toBe(6); // 2 losers R1 + 2 winners R1 + 1 losers R2 + 1 winners R2
    expect(state.stage).toBe('FINISHED');
    expect(state.losersChampionId).toBe('l3');
    expect(state.winnersChampionId).toBe('w3');
  });
});

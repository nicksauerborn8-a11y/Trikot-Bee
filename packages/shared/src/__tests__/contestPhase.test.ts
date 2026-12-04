import { describe, expect, it } from 'vitest';
import {
  compareLeaderboardEntries,
  getContestPhase,
  type RankedSubmissionInput,
} from '../contestPhase.js';

describe('getContestPhase', () => {
  const contest = {
    submissionStart: '2026-05-01T10:00:00.000Z',
    votingStart: '2026-05-10T10:00:00.000Z',
    votingEnd: '2026-05-20T10:00:00.000Z',
  };

  it('returns UPCOMING before submissionStart', () => {
    expect(getContestPhase(contest, new Date('2026-05-01T09:59:59.999Z'))).toBe('UPCOMING');
  });

  it('returns SUBMISSION at exact submissionStart and before votingStart', () => {
    expect(getContestPhase(contest, new Date('2026-05-01T10:00:00.000Z'))).toBe('SUBMISSION');
    expect(getContestPhase(contest, new Date('2026-05-10T09:59:59.999Z'))).toBe('SUBMISSION');
  });

  it('returns VOTING at exact votingStart and before votingEnd', () => {
    expect(getContestPhase(contest, new Date('2026-05-10T10:00:00.000Z'))).toBe('VOTING');
    expect(getContestPhase(contest, new Date('2026-05-20T09:59:59.999Z'))).toBe('VOTING');
  });

  it('returns CLOSED at exact votingEnd and afterwards', () => {
    expect(getContestPhase(contest, new Date('2026-05-20T10:00:00.000Z'))).toBe('CLOSED');
    expect(getContestPhase(contest, new Date('2026-06-01T00:00:00.000Z'))).toBe('CLOSED');
  });

  it('accepts Date objects as contest timestamps', () => {
    expect(
      getContestPhase(
        {
          submissionStart: new Date(contest.submissionStart),
          votingStart: new Date(contest.votingStart),
          votingEnd: new Date(contest.votingEnd),
        },
        new Date('2026-05-12T12:00:00.000Z')
      )
    ).toBe('VOTING');
  });
});

describe('compareLeaderboardEntries', () => {
  it('sorts by totalPoints desc, voteCount desc, submittedAt asc, then submissionId asc', () => {
    const entries: RankedSubmissionInput[] = [
      {
        submissionId: 'sub-b',
        totalPoints: 10,
        voteCount: 5,
        submittedAt: '2026-05-02T10:00:00.000Z',
      },
      {
        submissionId: 'sub-a',
        totalPoints: 10,
        voteCount: 5,
        submittedAt: '2026-05-02T10:00:00.000Z',
      },
      {
        submissionId: 'sub-earlier',
        totalPoints: 10,
        voteCount: 5,
        submittedAt: '2026-05-01T10:00:00.000Z',
      },
      {
        submissionId: 'sub-more-votes',
        totalPoints: 10,
        voteCount: 7,
        submittedAt: '2026-05-05T10:00:00.000Z',
      },
      {
        submissionId: 'sub-top-points',
        totalPoints: 15,
        voteCount: 3,
        submittedAt: '2026-05-09T10:00:00.000Z',
      },
      {
        submissionId: 'sub-low-points',
        totalPoints: 5,
        voteCount: 10,
        submittedAt: '2026-05-01T00:00:00.000Z',
      },
    ];

    const sortedIds = [...entries]
      .sort(compareLeaderboardEntries)
      .map((entry) => entry.submissionId);

    expect(sortedIds).toEqual([
      'sub-top-points',
      'sub-more-votes',
      'sub-earlier',
      'sub-a',
      'sub-b',
      'sub-low-points',
    ]);
  });
});

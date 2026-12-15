import { describe, expect, it } from 'vitest';
import type { ContestDTO } from '@trikot-bee/shared';
import {
  formatCountdownMMSS,
  pickActiveDesignTimerContest,
} from '../ContestFestiveEffects';

function makeContest(
  id: string,
  designTimer: { endsAt: string; durationSec: number } | null,
  phase: ContestDTO['phase'] = 'SUBMISSION'
): ContestDTO {
  return {
    id,
    createdBy: 'admin-1',
    title: `Contest ${id}`,
    description: 'Test contest description',
    requiredTemplateId: null,
    submissionStart: '2026-12-14T10:00:00.000Z',
    votingStart: '2026-12-14T11:00:00.000Z',
    votingEnd: '2026-12-14T12:00:00.000Z',
    maxVotesPerUser: 3,
    allowSelfVote: false,
    phase,
    submissionCount: 0,
    spotlight: null,
    designTimer,
  };
}

describe('formatCountdownMMSS', () => {
  it('formats 15 minutes (900s), partial minutes, and zero', () => {
    expect(formatCountdownMMSS(900)).toBe('15:00');
    expect(formatCountdownMMSS(65)).toBe('01:05');
    expect(formatCountdownMMSS(0)).toBe('00:00');
    expect(formatCountdownMMSS(-4)).toBe('00:00');
  });
});

describe('pickActiveDesignTimerContest', () => {
  const nowMs = Date.parse('2026-12-14T10:15:00.000Z');

  it('prefers the soonest still-running countdown over recently expired ones', () => {
    const expiredRecent = makeContest('expired-recent', {
      endsAt: new Date(nowMs - 30_000).toISOString(),
      durationSec: 900,
    });
    const runningLater = makeContest('later', {
      endsAt: new Date(nowMs + 600_000).toISOString(),
      durationSec: 900,
    });
    const runningSoonest = makeContest('soonest', {
      endsAt: new Date(nowMs + 120_000).toISOString(),
      durationSec: 900,
    });

    const picked = pickActiveDesignTimerContest(
      [expiredRecent, runningLater, runningSoonest],
      nowMs
    );
    expect(picked?.id).toBe('soonest');
  });

  it('keeps showing a countdown expired within the 5-minute grace window and ignores older ones', () => {
    const expiredOld = makeContest('expired-old', {
      endsAt: new Date(nowMs - 6 * 60_000).toISOString(),
      durationSec: 900,
    });
    const expiredGrace = makeContest('expired-grace', {
      endsAt: new Date(nowMs - 2 * 60_000).toISOString(),
      durationSec: 900,
    });

    expect(pickActiveDesignTimerContest([expiredOld, expiredGrace], nowMs)?.id).toBe(
      'expired-grace'
    );
    expect(pickActiveDesignTimerContest([expiredOld], nowMs)).toBeNull();
  });

  it('ignores CLOSED contests even if designTimer.endsAt is within the 5-minute grace window', () => {
    const closedContest = makeContest(
      'closed-contest',
      {
        endsAt: new Date(nowMs - 30_000).toISOString(),
        durationSec: 900,
      },
      'CLOSED'
    );
    expect(pickActiveDesignTimerContest([closedContest], nowMs)).toBeNull();
  });
});

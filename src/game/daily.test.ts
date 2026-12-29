import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY_DAILY,
  buildDailyShareCard,
  computeDailyStreak,
  dailyDoneCount,
  getDailyChallenges,
  hashDateSeed,
  isDailyComplete,
  todayKey,
} from './daily';
import { KNOWN_STORAGE_KEYS } from './storage';

describe('Harbor Daily (offline seeded rituals)', () => {
  it('registers STORAGE_KEY_DAILY for localStorage fallback hydration', () => {
    expect(KNOWN_STORAGE_KEYS).toContain(STORAGE_KEY_DAILY);
  });

  it('produces identical challenges for the same date and varies across days', () => {
    const a1 = getDailyChallenges('2026-12-29');
    const a2 = getDailyChallenges('2026-12-29');
    const b = getDailyChallenges('2026-12-30');
    expect(a1).toEqual(a2);
    expect(hashDateSeed('2026-12-29')).not.toBe(hashDateSeed('2026-12-30'));
    expect(a1.seed).not.toBe(b.seed);
  });

  it('formats local date keys and counts daily completions accurately', () => {
    expect(todayKey(new Date(2026, 11, 29))).toBe('2026-12-29');
    expect(dailyDoneCount(undefined)).toBe(0);
    expect(dailyDoneCount({ classic: { score: 1200, detail: 'L2' } })).toBe(1);
    expect(
      isDailyComplete({
        classic: { score: 1200, detail: 'L2' },
        blast: { score: 800, detail: 'cube' },
        tower: { height: 5.2, detail: 'ok' },
      }),
    ).toBe(true);
  });

  it('computes consecutive daily streaks gracefully', () => {
    const log = {
      '2026-12-27': { classic: { score: 500, detail: '' } },
      '2026-12-28': { blast: { score: 800, detail: '' } },
      '2026-12-29': { tower: { height: 5.0, detail: '' } },
    };
    expect(computeDailyStreak(log, '2026-12-29')).toBe(3);
    expect(computeDailyStreak(log, '2026-12-30')).toBe(3); // yesterday still alive
    expect(computeDailyStreak(log, '2026-12-31')).toBe(0);
  });

  it('builds a clean plain-text share card', () => {
    const card = buildDailyShareCard('2026-12-29', {
      classic: { score: 4200, detail: 'L3' },
      tower: { height: 6.4, detail: 'beacon' },
    });
    expect(card).toContain('Tessera Harbor Daily · 2026-12-29 (2/3)');
    expect(card).toContain('4,200 pts');
    expect(card).toContain('6.4 m');
  });
});

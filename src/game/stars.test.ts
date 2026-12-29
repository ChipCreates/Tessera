import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY_STARS,
  computeBlastStars,
  computeTowerStars,
  formatRaceTime,
  getStars,
  recordStars,
  totalStars,
} from './stars';
import { KNOWN_STORAGE_KEYS } from './storage';

describe('stars mastery system', () => {
  it('registers STORAGE_KEY_STARS for localStorage fallback hydration', () => {
    expect(KNOWN_STORAGE_KEYS).toContain(STORAGE_KEY_STARS);
  });

  it('tracks best star counts monotonically per level', () => {
    let map = {};
    map = recordStars(map, 'blast', 1, 2);
    expect(getStars(map, 'blast', 1)).toBe(2);
    map = recordStars(map, 'blast', 1, 1); // never downgrade
    expect(getStars(map, 'blast', 1)).toBe(2);
    map = recordStars(map, 'tower', 2, 3);
    expect(totalStars(map)).toBe(5);
  });

  it('computes Blast and Tower star ratings accurately', () => {
    expect(computeBlastStars({ won: false, buriedHoles: 0, score: 9999, goalPlanes: 1, planeCapacity: 64 })).toBe(0);
    expect(computeBlastStars({ won: true, buriedHoles: 4, score: 500, goalPlanes: 1, planeCapacity: 64 })).toBe(1);
    expect(computeBlastStars({ won: true, buriedHoles: 2, score: 500, goalPlanes: 1, planeCapacity: 64 })).toBe(2);
    expect(computeBlastStars({ won: true, buriedHoles: 0, score: 500, goalPlanes: 1, planeCapacity: 64 })).toBe(3);

    expect(computeTowerStars({ won: false, fallen: 0, bestHeight: 10, targetHeight: 4.2 })).toBe(0);
    expect(computeTowerStars({ won: true, fallen: 2, bestHeight: 4.3, targetHeight: 4.2 })).toBe(1);
    expect(computeTowerStars({ won: true, fallen: 0, bestHeight: 4.3, targetHeight: 4.2 })).toBe(2);
    expect(computeTowerStars({ won: true, fallen: 0, bestHeight: 5.8, targetHeight: 4.2 })).toBe(3);
  });

  it('formats sprint/blitz race times cleanly', () => {
    expect(formatRaceTime(0)).toBe('0:00.0');
    expect(formatRaceTime(84350)).toBe('1:24.3');
  });
});

import { describe, expect, it } from 'vitest';
import { BLAST_LEVELS, CLASSIC_LEVELS, GEO_CHALLENGES, TOWER_LEVELS, clampLevel, geoChallengeMet, isUnlocked } from './levels';

describe('segment levels', () => {
  it('every segment has several levels with variation', () => {
    expect(CLASSIC_LEVELS.length).toBeGreaterThanOrEqual(8);
    expect(BLAST_LEVELS.length).toBeGreaterThanOrEqual(10);
    expect(TOWER_LEVELS.length).toBeGreaterThanOrEqual(10);
    expect(GEO_CHALLENGES.length).toBeGreaterThanOrEqual(6);
    expect(new Set(BLAST_LEVELS.map((l) => l.shape)).size).toBe(3);
    // Chip discoverability: one arena shape per opening level, all upfront
    expect(BLAST_LEVELS.slice(0, 3).map((l) => l.shape)).toEqual(['cube', 'cylinder', 'pyramid']);
    expect(TOWER_LEVELS[11].targetMeters).toBeGreaterThan(TOWER_LEVELS[0].targetMeters);
    expect(TOWER_LEVELS[11].baseSize).toBeLessThan(TOWER_LEVELS[0].baseSize);
  });
  it('unlock + clamp logic', () => {
    expect(isUnlocked(1, 1)).toBe(true);
    expect(isUnlocked(2, 1)).toBe(false);
    expect(clampLevel(99, 12)).toBe(12);
    expect(clampLevel(0, 12)).toBe(1);
  });
  it('geo challenge goals', () => {
    expect(geoChallengeMet(GEO_CHALLENGES[0], 12, 0)).toBe(true);
    expect(geoChallengeMet(GEO_CHALLENGES[0], 11, 9999)).toBe(false);
    expect(geoChallengeMet(GEO_CHALLENGES[1], 0, 30)).toBe(true);
  });
});

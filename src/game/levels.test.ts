import { describe, expect, it } from 'vitest';
import { BLAST_LEVELS, CLASSIC_LEVELS, GEO_CHALLENGES, MATERIAL_ORDER, TOWER_LEVELS, clampLevel, geoChallengeMet, isUnlocked, materialNoteForLevel, materialPoolForCampaignStage, materialPoolForGeoChallenge, materialPoolForLevel, newMaterialForLevel } from './levels';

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
  it('material progression: solid first, then one material at a time', () => {
    expect(materialPoolForLevel(1)).toEqual(['solid']);
    expect(materialPoolForLevel(3)).toEqual(['solid']);
    expect(materialPoolForLevel(4)).toEqual(['wood']);
    expect(materialPoolForLevel(7)).toEqual(['wood', 'stone', 'rubber', 'steel']);
    expect(materialPoolForLevel(10)).toEqual(MATERIAL_ORDER);
    expect(materialPoolForLevel(12)).toEqual(MATERIAL_ORDER);
    expect(newMaterialForLevel(4)).toBe('wood');
    expect(newMaterialForLevel(10)).toBe('energy');
    expect(newMaterialForLevel(11)).toBeNull();
    expect(materialNoteForLevel(2)).toContain('Solid');
    expect(materialNoteForLevel(7)).toContain('Steel');
    expect(materialPoolForGeoChallenge(1)).toEqual(['solid']);
    expect(materialPoolForGeoChallenge(2)).toEqual(['wood', 'stone']);
    expect(materialPoolForGeoChallenge(null)).toContain('energy');
    expect(materialPoolForCampaignStage(4)).toEqual(['solid']);
    expect(materialPoolForCampaignStage(7)).toEqual(['wood']);
    // Stable array identity prevents GeoViewport effect from remounting 3D scenes on re-render
    expect(materialPoolForLevel(1)).toBe(materialPoolForLevel(2));
    expect(materialPoolForLevel(7)).toBe(materialPoolForLevel(7));
    expect(materialPoolForGeoChallenge(null)).toBe(materialPoolForGeoChallenge(null));
    expect(materialPoolForGeoChallenge(3)).toBe(materialPoolForGeoChallenge(3));
  });
});

// 3-Star Mastery ratings persisted locally in SQLite (no servers, Grey Harbor law).

export const STORAGE_KEY_STARS = 'tessera_gh_stars_v1';

export type StarMap = Record<string, number>; // key -> 0..3

export function starKey(segment: 'blast' | 'tower' | 'campaign' | 'geo', level: number): string {
  return `${segment}:${level}`;
}

export function getStars(map: StarMap, segment: 'blast' | 'tower' | 'campaign' | 'geo', level: number): number {
  return Math.max(0, Math.min(3, Math.floor(map[starKey(segment, level)] ?? 0)));
}

export function recordStars(
  map: StarMap,
  segment: 'blast' | 'tower' | 'campaign' | 'geo',
  level: number,
  earned: number,
): StarMap {
  const key = starKey(segment, level);
  const clamped = Math.max(0, Math.min(3, Math.floor(earned)));
  const prev = map[key] ?? 0;
  if (clamped <= prev) return map;
  return { ...map, [key]: clamped };
}

export function totalStars(map: StarMap): number {
  return Object.values(map).reduce((sum, n) => sum + Math.max(0, Math.min(3, Math.floor(n))), 0);
}

/**
 * Blast 3D star criteria:
 * - 1★: Complete the goal planes
 * - 2★: Finish with 2 or fewer buried holes remaining
 * - 3★: Finish with 0 buried holes (clean stack!) OR bonus score achieved
 */
export function computeBlastStars(opts: {
  won: boolean;
  buriedHoles: number;
  score: number;
  goalPlanes: number;
  planeCapacity: number;
}): number {
  if (!opts.won) return 0;
  const parScore = opts.goalPlanes * opts.planeCapacity * 12;
  if (opts.buriedHoles === 0 || opts.score >= parScore * 1.45) return 3;
  if (opts.buriedHoles <= 2 || opts.score >= parScore) return 2;
  return 1;
}

/**
 * Tower 3D star criteria:
 * - 1★: Reach target height and hold steady 2s
 * - 2★: Win with 0 fallen blocks
 * - 3★: Win with 0 fallen blocks AND reach target + 1.2 m (or peak >= target + 1.5 m)
 */
export function computeTowerStars(opts: {
  won: boolean;
  fallen: number;
  bestHeight: number;
  targetHeight: number;
}): number {
  if (!opts.won) return 0;
  if (opts.bestHeight >= opts.targetHeight + 1.5) return 3;
  if (opts.fallen === 0 && opts.bestHeight >= opts.targetHeight + 1.2) return 3;
  if (opts.fallen === 0) return 2;
  return 1;
}

/** Format milliseconds as M:SS.t (e.g. 1:24.3) for 40-Line Sprint & 2-Min Blitz. */
export function formatRaceTime(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSec = safe / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}

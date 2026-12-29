// Pure grid/layer helpers for Blast 3D (cube, pyramid, cylinder).
// Kept free of Three.js / Rapier runtime imports so vitest can test them directly.

export const HIGHLIGHT_THRESHOLD = 0.75;

/**
 * Return the layer/ring index with the highest fill ratio that is at least
 * HIGHLIGHT_THRESHOLD (75%) full but not yet complete. Ties favor the lower
 * index so players finish foundational layers first.
 */
export function findHighlightLayer(
  counts: number[],
  capacities: number[],
  threshold = HIGHLIGHT_THRESHOLD,
): { index: number; count: number; capacity: number; ratio: number } | null {
  let best: { index: number; count: number; capacity: number; ratio: number } | null = null;
  for (let i = 0; i < counts.length; i++) {
    const cap = capacities[i] ?? 0;
    const count = counts[i] ?? 0;
    if (cap <= 0 || count >= cap) continue;
    const ratio = count / cap;
    if (ratio < threshold) continue;
    if (!best || ratio > best.ratio) {
      best = { index: i, count, capacity: cap, ratio };
    }
  }
  return best;
}

/**
 * Count empty cells inside a 3D grid that have at least one occupied cell
 * directly above them in the same column (buried holes / overhangs).
 */
export function countBuriedHoles<T>(
  grid: (T | null)[][][],
  isValidCell?: (x: number, y: number, z: number) => boolean,
): number {
  const layers = grid.length;
  if (layers === 0) return 0;
  const width = grid[0].length;
  const depth = width > 0 ? grid[0][0].length : 0;
  let holes = 0;

  for (let x = 0; x < width; x++) {
    for (let z = 0; z < depth; z++) {
      let seenAbove = false;
      for (let y = layers - 1; y >= 0; y--) {
        if (grid[y][x][z] !== null) {
          seenAbove = true;
        } else if (seenAbove && (!isValidCell || isValidCell(x, y, z))) {
          holes++;
        }
      }
    }
  }
  return holes;
}

/**
 * Lowest layer index that has at least one empty valid cell.
 * Used by X-ray peek to fade blocks sitting above the working floor.
 */
export function lowestIncompleteLayer<T>(
  grid: (T | null)[][][],
  isValidCell?: (x: number, y: number, z: number) => boolean,
): number {
  const layers = grid.length;
  for (let y = 0; y < layers; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      for (let z = 0; z < grid[y][x].length; z++) {
        if (isValidCell && !isValidCell(x, y, z)) continue;
        if (grid[y][x][z] === null) return y;
      }
    }
  }
  return layers;
}

/**
 * Collapse full layers out of a 3D Blast grid (Cube or Pyramid).
 * In Pyramid mode every lower tier is strictly wider than the tier above it,
 * so compacting surviving layers downward preserves every block inside valid
 * bounds and keeps upper tiers grounded on the cleared layer below.
 */
export function collapseGridLayers<T>(
  grid: (T | null)[][][],
  fullYs: number[],
): (T | null)[][][] {
  const layers = grid.length;
  const width = layers > 0 ? grid[0].length : 0;
  const depth = width > 0 ? grid[0][0].length : 0;
  const fullSet = new Set(fullYs);

  const survivors: (T | null)[][][] = [];
  for (let y = 0; y < layers; y++) {
    if (!fullSet.has(y)) survivors.push(grid[y]);
  }
  while (survivors.length < layers) {
    survivors.push(
      Array.from({ length: width }, () => new Array<T | null>(depth).fill(null)),
    );
  }
  return survivors;
}

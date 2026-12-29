// Pure 3D polyomino and grid-drop rules for Blast 3D (cube & pyramid).
// Zero Three.js / Rapier imports so vitest can verify placements directly.

export type BlastCell = [number, number, number];
export type TipAxis = 'x' | '-x' | 'z' | '-z';

export function normalizeCells(cells: BlastCell[]): void {
  const minX = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  const minZ = Math.min(...cells.map((c) => c[2]));
  for (const c of cells) {
    c[0] -= minX;
    c[1] -= minY;
    c[2] -= minZ;
  }
}

export function shapeKeyCells(cells: BlastCell[]): string {
  const copy = cells.map((c) => [...c] as BlastCell);
  normalizeCells(copy);
  return copy.map((c) => c.join(',')).sort().join(';');
}

export function rotateCellsAround(cells: BlastCell[], axis: TipAxis, dir: 1 | -1): BlastCell[] {
  const effective = axis.startsWith('-') ? -dir : dir;
  const isX = axis === 'x' || axis === '-x';
  const out = cells.map(([x, y, z]): BlastCell => {
    if (isX) return effective > 0 ? [x, -z, y] : [x, z, -y];
    return effective > 0 ? [-y, x, z] : [y, -x, z];
  });
  normalizeCells(out);
  return out;
}

export function allOrientations(cells: BlastCell[]): BlastCell[][] {
  const seen = new Set<string>();
  const out: BlastCell[][] = [];
  let current = cells.map((c) => [...c] as BlastCell);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const copy = current.map((c) => [...c] as BlastCell);
      normalizeCells(copy);
      const key = copy.map((c) => c.join(',')).sort().join(';');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(copy);
      }
      current = current.map(([x, y, z]): BlastCell => [x, -z, y]);
    }
    current = current.map(([x, y, z]): BlastCell => [z, y, -x]);
  }
  return out;
}

/**
 * Compute the lowest valid landing layer for a polyomino dropped at (gx, gz),
 * or null if out of bounds, over maxLayers, or blocked by an invalid tier cell.
 * When `phaseThrough` is true (Energy material trait), the piece can drop
 * directly into the lowest empty valid pocket beneath overhangs.
 */
export function computeDropHeight<T>(
  grid: (T | null)[][][],
  width: number,
  depth: number,
  maxLayers: number,
  cells: BlastCell[],
  gx: number,
  gz: number,
  isValidCell: (x: number, y: number, z: number) => boolean,
  phaseThrough = false,
): number | null {
  for (const [cx, , cz] of cells) {
    if (gx + cx < 0 || gx + cx >= width || gz + cz < 0 || gz + cz >= depth) return null;
  }

  if (phaseThrough) {
    for (let baseY = 0; baseY < maxLayers; baseY++) {
      let fits = true;
      for (const [cx, cy, cz] of cells) {
        const ty = baseY + cy;
        if (ty < 0 || ty >= maxLayers || !isValidCell(gx + cx, ty, gz + cz)) {
          fits = false;
          break;
        }
        if (grid[ty][gx + cx][gz + cz] !== null) {
          fits = false;
          break;
        }
      }
      if (fits) return baseY;
    }
    return null;
  }

  let landY = 0;
  for (const [cx, cy, cz] of cells) {
    let colTop = 0;
    for (let y = maxLayers - 1; y >= 0; y--) {
      if (grid[y][gx + cx][gz + cz] !== null) {
        colTop = y + 1;
        break;
      }
    }
    landY = Math.max(landY, colTop - cy);
  }
  for (const [cx, cy, cz] of cells) {
    const ty = landY + cy;
    if (ty < 0 || ty >= maxLayers) return null;
    if (!isValidCell(gx + cx, ty, gz + cz)) return null;
    if (grid[ty][gx + cx][gz + cz] !== null) return null;
  }
  return landY;
}

export interface BlastPlaneBonusResult {
  gained: number;
  heavyBonus: number;
  monolith: boolean;
  dominantMaterial: string | null;
}

/**
 * Compute plane-clear score with material progression bonuses:
 * - Heavy Ballast: +25 pts per Steel or Stone cell in cleared planes.
 * - Monolith (2×): if a single non-solid material makes up >= 50% of cleared cells.
 */
export function scoreBlastClear(
  planeCapacity: number,
  clearedPlanes: number,
  clearedMaterials: string[],
): BlastPlaneBonusResult {
  const base = clearedPlanes * (planeCapacity * 10) * clearedPlanes;
  const counts = new Map<string, number>();
  let heavyCells = 0;
  for (const m of clearedMaterials) {
    counts.set(m, (counts.get(m) ?? 0) + 1);
    if (m === 'steel' || m === 'stone') heavyCells++;
  }
  let dominantMaterial: string | null = null;
  let dominantCount = 0;
  for (const [mat, cnt] of counts.entries()) {
    if (mat === 'solid') continue;
    if (cnt > dominantCount) {
      dominantCount = cnt;
      dominantMaterial = mat;
    }
  }
  const monolith =
    clearedMaterials.length > 0 &&
    dominantMaterial !== null &&
    dominantCount / clearedMaterials.length >= 0.5;
  const heavyBonus = heavyCells * 25;
  const gained = (monolith ? base * 2 : base) + heavyBonus;
  return { gained, heavyBonus, monolith, dominantMaterial };
}

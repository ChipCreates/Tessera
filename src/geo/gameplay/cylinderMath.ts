// Pure polar grid & orientation math for Cylinder Blast 3D.
// Zero Three.js / Rapier imports so vitest can verify placement and aiming directly.

export type PolarCell = [number, number, number]; // [dr, dy, ds]

export function modSector(s: number, sectors: number): number {
  return ((s % sectors) + sectors) % sectors;
}

export function normalizePolar(cells: PolarCell[]): void {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minY = Math.min(...cells.map((c) => c[1]));
  const minS = Math.min(...cells.map((c) => c[2]));
  for (const c of cells) {
    c[0] -= minR;
    c[1] -= minY;
    c[2] -= minS;
  }
}

export function polarKey(cells: PolarCell[]): string {
  const copy = cells.map((c) => [...c] as PolarCell);
  normalizePolar(copy);
  return copy.map((c) => c.join(',')).sort().join(';');
}

export function rotatePolarYaw(cells: PolarCell[], dir: 1 | -1, rings: number): PolarCell[] {
  const next = cells.map(([dr, dy, ds]): PolarCell =>
    dir > 0 ? [-ds, dy, dr] : [ds, dy, -dr],
  );
  normalizePolar(next);
  const maxDr = Math.max(...next.map((c) => c[0]));
  if (maxDr >= rings) {
    const curMaxDr = Math.max(...cells.map((c) => c[0]));
    const mirrored = cells.map(([dr, dy, ds]): PolarCell => [curMaxDr - dr, dy, ds]);
    normalizePolar(mirrored);
    return mirrored;
  }
  return next;
}

export function tipPolar(cells: PolarCell[], axis: 'r' | 's', dir: 1 | -1): PolarCell[] {
  const out = cells.map(([dr, dy, ds]): PolarCell => {
    if (axis === 'r') return dir > 0 ? [dr, -ds, dy] : [dr, ds, -dy];
    return dir > 0 ? [-dy, dr, ds] : [dy, -dr, ds];
  });
  normalizePolar(out);
  return out;
}

/**
 * Enumerate every distinct valid polar orientation reachable by player
 * Rotate (yaw) and Tip actions so game-over checks never produce false
 * positives when a rotated/tipped piece still fits.
 */
export function allPolarOrientations(
  cells: PolarCell[],
  rings: number,
  maxH: number,
): PolarCell[][] {
  const start = cells.map((c) => [...c] as PolarCell);
  normalizePolar(start);
  const seen = new Set<string>([polarKey(start)]);
  const out: PolarCell[][] = [start];
  const queue: PolarCell[][] = [start];

  const isValid = (cand: PolarCell[]) =>
    Math.max(...cand.map((c) => c[0])) < rings &&
    Math.max(...cand.map((c) => c[1])) < maxH;

  while (queue.length > 0 && out.length < 48) {
    const cur = queue.shift()!;
    const candidates: PolarCell[][] = [
      rotatePolarYaw(cur, 1, rings),
      rotatePolarYaw(cur, -1, rings),
      tipPolar(cur, 'r', 1),
      tipPolar(cur, 'r', -1),
      tipPolar(cur, 's', 1),
      tipPolar(cur, 's', -1),
    ];
    for (const cand of candidates) {
      if (!isValid(cand)) continue;
      const k = polarKey(cand);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(cand);
        queue.push(cand);
      }
    }
  }
  return out;
}

/**
 * Map a world XZ hit point on the y=0 board plane to its matching sector index.
 * Matches Three.js `mesh.rotation.y = -s * SECTOR_ANGLE`, which rotates local +X
 * to `(cos(s * SECTOR_ANGLE), 0, sin(s * SECTOR_ANGLE))` (so `atan2(z, x) = +s * SECTOR_ANGLE`).
 */
export function sectorFromWorldXZ(x: number, z: number, sectors: number): number {
  const sectorAngle = (Math.PI * 2) / sectors;
  const ang = Math.atan2(z, x);
  return modSector(Math.round(ang / sectorAngle), sectors);
}

/**
 * Compute the lowest landing layer for a polar piece at `(baseR, baseS)`,
 * or null if out of bounds or exceeding `maxH`.
 */
export function computePolarDropHeight<T>(
  grid: (T | null)[][][],
  rings: number,
  sectors: number,
  maxH: number,
  cells: PolarCell[],
  baseR: number,
  baseS: number,
): number | null {
  for (const [dr] of cells) {
    if (baseR + dr < 0 || baseR + dr >= rings) return null;
  }
  let landY = 0;
  for (const [dr, dy, ds] of cells) {
    const rr = baseR + dr;
    const ss = modSector(baseS + ds, sectors);
    let colTop = 0;
    for (let y = maxH - 1; y >= 0; y--) {
      if (grid[y][rr][ss] !== null) {
        colTop = y + 1;
        break;
      }
    }
    landY = Math.max(landY, colTop - dy);
  }
  for (const [dr, dy, ds] of cells) {
    const ty = landY + dy;
    const rr = baseR + dr;
    const ss = modSector(baseS + ds, sectors);
    if (ty < 0 || ty >= maxH) return null;
    if (grid[ty][rr][ss] !== null) return null;
  }
  return landY;
}

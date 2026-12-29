import { describe, expect, it } from 'vitest';
import {
  allPolarOrientations,
  computePolarDropHeight,
  sectorFromWorldXZ,
  type PolarCell,
} from './cylinderMath';

const makePolarGrid = (h: number, rings: number, sectors: number): (string | null)[][][] =>
  Array.from({ length: h }, () =>
    Array.from({ length: rings }, () => new Array<string | null>(sectors).fill(null)),
  );

describe('cylinderMath sectorFromWorldXZ', () => {
  it('matches Three.js mesh.rotation.y = -s * SECTOR_ANGLE for every sector', () => {
    const sectors = 12;
    const step = (Math.PI * 2) / sectors;
    for (let s = 0; s < sectors; s++) {
      // Three.js Y-rotation of local +X (r, 0, 0) by ry = -s * step:
      // x' = r * cos(ry), z' = -r * sin(ry) = +r * sin(s * step)
      const ry = -s * step;
      const worldX = 4.0 * Math.cos(ry);
      const worldZ = -4.0 * Math.sin(ry);
      expect(sectorFromWorldXZ(worldX, worldZ, sectors)).toBe(s);
    }
  });
});

describe('cylinderMath allPolarOrientations & fit detection', () => {
  it('enumerates rotated and tipped orientations for a 3-ring radial spoke', () => {
    const spoke: PolarCell[] = [[0, 0, 0], [1, 0, 0], [2, 0, 0]];
    const orients = allPolarOrientations(spoke, 3, 12);
    // Should include the radial spoke, a 3-sector arc (yaw rotated), and a vertical 3-pillar (tipped)
    expect(orients.length).toBeGreaterThanOrEqual(3);
    expect(orients.some((o) => Math.max(...o.map((c) => c[2])) === 2)).toBe(true);
    expect(orients.some((o) => Math.max(...o.map((c) => c[1])) === 2)).toBe(true);
  });

  it('finds a valid rotated placement when the default orientation is blocked', () => {
    // 2-layer grid where only ring 0 has free height at y=0..1, while ring 1 is completely full
    const g = makePolarGrid(2, 3, 12);
    for (let y = 0; y < 2; y++) {
      for (let s = 0; s < 12; s++) {
        g[y][1][s] = 'full';
        g[y][2][s] = 'full';
      }
    }
    const radial2: PolarCell[] = [[0, 0, 0], [1, 0, 0]];
    // Default radial orientation cannot fit because ring 1 is full
    expect(computePolarDropHeight(g, 3, 12, 2, radial2, 0, 0)).toBeNull();
    // Rotated into an arc along ring 0, it DOES fit!
    const orients = allPolarOrientations(radial2, 3, 2);
    const fitsSomewhere = orients.some((o) =>
      computePolarDropHeight(g, 3, 12, 2, o, 0, 0) !== null,
    );
    expect(fitsSomewhere).toBe(true);
  });
});

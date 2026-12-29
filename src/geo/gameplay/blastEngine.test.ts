import { describe, expect, it } from 'vitest';
import {
  allOrientations,
  computeDropHeight,
  normalizeCells,
  rotateCellsAround,
  shapeKeyCells,
  type BlastCell,
} from './blastEngine';

const makeGrid = (layers: number, w: number, d: number): (string | null)[][][] =>
  Array.from({ length: layers }, () =>
    Array.from({ length: w }, () => new Array<string | null>(d).fill(null)),
  );

const alwaysValid = () => true;

describe('blastEngine polyomino math', () => {
  it('normalizes cells to origin (0,0,0)', () => {
    const cells: BlastCell[] = [[2, 3, 4], [3, 3, 4]];
    normalizeCells(cells);
    expect(cells).toEqual([[0, 0, 0], [1, 0, 0]]);
  });

  it('produces deduplicated 3D orientations', () => {
    const cube: BlastCell[] = [[0, 0, 0]];
    expect(allOrientations(cube)).toHaveLength(1);

    const bar3: BlastCell[] = [[0, 0, 0], [1, 0, 0], [2, 0, 0]];
    expect(allOrientations(bar3)).toHaveLength(3);
  });

  it('rotates a flat bar upright around the Z axis', () => {
    const bar: BlastCell[] = [[0, 0, 0], [1, 0, 0]];
    const tipped = rotateCellsAround(bar, 'z', 1);
    expect(shapeKeyCells(tipped)).not.toBe(shapeKeyCells(bar));
    expect(tipped.some(([, y]) => y === 1)).toBe(true);
  });
});

describe('blastEngine computeDropHeight', () => {
  it('lands flat on empty floor and stacks on top of occupied columns', () => {
    const g = makeGrid(6, 4, 4);
    const domino: BlastCell[] = [[0, 0, 0], [1, 0, 0]];
    expect(computeDropHeight(g, 4, 4, 6, domino, 1, 1, alwaysValid)).toBe(0);
    g[0][2][1] = 'x';
    expect(computeDropHeight(g, 4, 4, 6, domino, 1, 1, alwaysValid)).toBe(1);
  });

  it('returns null out of bounds or when hitting maxLayers', () => {
    const g = makeGrid(2, 4, 4);
    const tall: BlastCell[] = [[0, 0, 0], [0, 1, 0], [0, 2, 0]];
    expect(computeDropHeight(g, 4, 4, 2, tall, 0, 0, alwaysValid)).toBeNull();
    expect(computeDropHeight(g, 4, 4, 2, [[0, 0, 0]], 4, 0, alwaysValid)).toBeNull();
  });

  it('enforces pyramid tier validity', () => {
    const g = makeGrid(6, 8, 8);
    const isPyramid = (x: number, y: number, z: number) => {
      const inset = Math.floor(y / 3);
      return x >= inset && x < 8 - inset && z >= inset && z < 8 - inset;
    };
    // Stack 3 blocks at corner (0, *, 0) so next lands at y=3 (tier 2, inset=1 -> invalid!)
    g[0][0][0] = 'a'; g[1][0][0] = 'b'; g[2][0][0] = 'c';
    expect(computeDropHeight(g, 8, 8, 6, [[0, 0, 0]], 0, 0, isPyramid)).toBeNull();
    // Inner cell (1, *, 1) is valid at tier 2
    g[0][1][1] = 'a'; g[1][1][1] = 'b'; g[2][1][1] = 'c';
    expect(computeDropHeight(g, 8, 8, 6, [[0, 0, 0]], 1, 1, isPyramid)).toBe(3);
  });
});

import { describe, expect, it } from 'vitest';
import {
  collapseGridLayers,
  countBuriedHoles,
  findHighlightLayer,
  lowestIncompleteLayer,
} from './blastMath';

const makeGrid = (layers: number, w: number, d: number): (string | null)[][][] =>
  Array.from({ length: layers }, () =>
    Array.from({ length: w }, () => new Array<string | null>(d).fill(null)),
  );

describe('Blast findHighlightLayer', () => {
  it('returns null when no layer is at least 75% full', () => {
    expect(findHighlightLayer([40, 20, 0], [64, 64, 64])).toBeNull();
  });

  it('picks the highest-fill incomplete layer >= 75%', () => {
    expect(findHighlightLayer([48, 56, 64], [64, 64, 64])).toEqual({
      index: 1,
      count: 56,
      capacity: 64,
      ratio: 56 / 64,
    });
  });

  it('breaks ties in favor of the lower foundational layer', () => {
    expect(findHighlightLayer([48, 48], [64, 64])?.index).toBe(0);
  });
});

describe('Blast buried holes & lowestIncompleteLayer', () => {
  it('counts empty cells with occupied blocks above them', () => {
    const g = makeGrid(3, 2, 2);
    g[2][0][0] = 'top';
    expect(countBuriedHoles(g)).toBe(2); // (0,0,0) and (0,1,0)
    g[0][0][0] = 'fill';
    expect(countBuriedHoles(g)).toBe(1);
  });

  it('finds the lowest layer with an empty valid cell', () => {
    const g = makeGrid(3, 2, 2);
    g[0][0][0] = 'a'; g[0][0][1] = 'a'; g[0][1][0] = 'a'; g[0][1][1] = 'a';
    expect(lowestIncompleteLayer(g)).toBe(1);
  });
});

describe('Blast collapseGridLayers (Cube & Pyramid)', () => {
  it('drops surviving upper layers down when a lower layer clears', () => {
    const g = makeGrid(4, 2, 2);
    g[0][0][0] = 'cleared';
    g[1][0][0] = 'tier2';
    g[2][1][1] = 'tier3';
    const next = collapseGridLayers(g, [0]);
    expect(next).toHaveLength(4);
    expect(next[0][0][0]).toBe('tier2');
    expect(next[1][1][1]).toBe('tier3');
    expect(next[3][0][0]).toBeNull();
  });
});

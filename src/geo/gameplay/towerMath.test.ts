import { describe, expect, it } from 'vitest';
import {
  blockBottomExtent,
  blockTopY,
  detectBridgeSpan,
  hasBlockFallen,
  isBlockSettled,
  MAX_FALLEN_BLOCKS,
} from './towerMath';

const IDENTITY = { x: 0, y: 0, z: 0, w: 1 };
const ROT_Z_90 = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 };
const ROT_X_90 = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
const ROT_Y_90 = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
const ROT_Y_45 = { x: 0, y: Math.sin(Math.PI / 8), z: 0, w: Math.cos(Math.PI / 8) };

describe('Tower blockTopY (rotated world-space height)', () => {
  it('measures upright blocks accurately', () => {
    expect(blockTopY('box', 1.0, IDENTITY)).toBeCloseTo(1.5, 5);
    expect(blockTopY('plank', 1.0, IDENTITY)).toBeCloseTo(1.14, 5);
    expect(blockTopY('beam', 2.0, IDENTITY)).toBeCloseTo(3.3, 5);
    expect(blockTopY('cylinder', 1.0, IDENTITY)).toBeCloseTo(1.6, 5);
    expect(blockTopY('sphere', 1.0, IDENTITY)).toBeCloseTo(1.55, 5);
    expect(blockTopY('lpiece', 1.0, IDENTITY)).toBeCloseTo(1.9, 5);
  });

  it('credits full upright height when a plank is tipped vertically', () => {
    // 2.4m plank rotated 90° around Z stands 1.2m above its center
    expect(blockTopY('plank', 2.0, ROT_Z_90)).toBeCloseTo(3.2, 5);
  });

  it('reduces top height when a tall beam is laid flat', () => {
    // 2.6m tall × 0.45m wide beam laid flat around Z or X has half-height 0.225m
    expect(blockTopY('beam', 1.0, ROT_Z_90)).toBeCloseTo(1.225, 5);
    expect(blockTopY('beam', 1.0, ROT_X_90)).toBeCloseTo(1.225, 5);
  });

  it('measures a cylinder laid on its side using its radius', () => {
    expect(blockTopY('cylinder', 1.0, ROT_X_90)).toBeCloseTo(1.5, 5);
  });

  it('keeps sphere height invariant under rotation', () => {
    expect(blockTopY('sphere', 2.0, ROT_Z_90)).toBeCloseTo(2.55, 5);
  });

  it('computes accurate bottom clearance extents for Tower drop height', () => {
    expect(blockBottomExtent('box', IDENTITY)).toBeCloseTo(0.5, 5);
    expect(blockBottomExtent('beam', IDENTITY)).toBeCloseTo(1.3, 5);
    expect(blockBottomExtent('beam', ROT_Z_90)).toBeCloseTo(0.225, 5);
    expect(blockBottomExtent('lpiece', IDENTITY)).toBeCloseTo(0.9, 5);
  });
});

describe('Geo Sandbox detectBridgeSpan (orientation-agnostic)', () => {
  it('detects East-West, North-South, and diagonal bridges', () => {
    expect(
      detectBridgeSpan([
        { kind: 'box', x: -0.9, y: 0.5, z: 0, top: 1.0, q: IDENTITY },
        { kind: 'box', x: 0.9, y: 0.5, z: 0, top: 1.0, q: IDENTITY },
        { kind: 'plank', x: 0, y: 1.14, z: 0, top: 1.28, q: IDENTITY },
      ]),
    ).toBe(true);

    // North-South bridge (plank rotated 90° around Y)
    expect(
      detectBridgeSpan([
        { kind: 'box', x: 0, y: 0.5, z: -0.9, top: 1.0, q: IDENTITY },
        { kind: 'box', x: 0, y: 0.5, z: 0.9, top: 1.0, q: IDENTITY },
        { kind: 'plank', x: 0, y: 1.14, z: 0, top: 1.28, q: ROT_Y_90 },
      ]),
    ).toBe(true);

    // Diagonal 45° bridge
    const d = 0.9 * Math.SQRT1_2;
    expect(
      detectBridgeSpan([
        { kind: 'box', x: -d, y: 0.5, z: d, top: 1.0, q: IDENTITY },
        { kind: 'box', x: d, y: 0.5, z: -d, top: 1.0, q: IDENTITY },
        { kind: 'plank', x: 0, y: 1.14, z: 0, top: 1.28, q: ROT_Y_45 },
      ]),
    ).toBe(true);
  });

  it('rejects single-pillar or vertically tipped planks', () => {
    expect(
      detectBridgeSpan([
        { kind: 'box', x: -0.9, y: 0.5, z: 0, top: 1.0, q: IDENTITY },
        { kind: 'plank', x: 0, y: 1.14, z: 0, top: 1.28, q: IDENTITY },
      ]),
    ).toBe(false);

    expect(
      detectBridgeSpan([
        { kind: 'box', x: -0.9, y: 0.5, z: 0, top: 1.0, q: IDENTITY },
        { kind: 'box', x: 0.9, y: 0.5, z: 0, top: 1.0, q: IDENTITY },
        { kind: 'plank', x: 0, y: 1.5, z: 0, top: 2.7, q: ROT_Z_90 },
      ]),
    ).toBe(false);
  });
});

describe('Tower isBlockSettled', () => {
  it('accepts stationary and gently settling blocks', () => {
    expect(isBlockSettled({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(isBlockSettled({ x: 0.1, y: -0.2, z: 0.1 }, { x: 0.2, y: 0.1, z: 0.2 })).toBe(true);
  });

  it('rejects falling, spinning, or freshly spawned mid-air blocks', () => {
    expect(isBlockSettled({ x: 0, y: -2.5, z: 0 }, { x: 0, y: 0, z: 0 }, 1.0)).toBe(false);
    expect(isBlockSettled({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1.5 }, 1.0)).toBe(false);
    expect(isBlockSettled({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0.05)).toBe(false);
  });
});

describe('Tower hasBlockFallen', () => {
  it('uses a 5-block collapse limit and flags blocks off the plinth', () => {
    expect(MAX_FALLEN_BLOCKS).toBe(5);
    expect(hasBlockFallen(0.5, 0, 0, 4.4)).toBe(false);
    expect(hasBlockFallen(-1.3, 0, 0, 4.4)).toBe(true);
    expect(hasBlockFallen(1.0, 9.5, 0, 4.4)).toBe(true);
  });
});

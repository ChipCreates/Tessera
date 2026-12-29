import { describe, expect, it } from 'vitest';
import { PinchTracker } from './pinch';

describe('PinchTracker', () => {
  it('returns null with zero or one active pointer', () => {
    const tracker = new PinchTracker();
    expect(tracker.count).toBe(0);
    expect(tracker.move(1, 10, 20)).toBeNull();

    tracker.down(1, 0, 0);
    expect(tracker.count).toBe(1);
    expect(tracker.move(1, 10, 20)).toBeNull();
  });

  it('ignores move events for unknown pointer ids', () => {
    const tracker = new PinchTracker();
    tracker.down(1, 0, 0);
    tracker.down(2, 100, 0);
    expect(tracker.move(99, 50, 50)).toBeNull();
  });

  it('computes pinch zoomFactor and midpoint delta for two fingers', () => {
    const tracker = new PinchTracker();
    tracker.down(1, 0, 0);
    tracker.down(2, 100, 0); // dist = 100, mid = (50, 0)

    // Spread fingers apart to (200, 20): dist = hypot(200, 20), mid = (100, 10)
    const spreadDist = Math.hypot(200, 20);
    const spread = tracker.move(2, 200, 20);
    expect(spread).not.toBeNull();
    expect(spread!.zoomFactor).toBeCloseTo(100 / spreadDist, 5);
    expect(spread!.dx).toBeCloseTo(50, 5);
    expect(spread!.dy).toBeCloseTo(10, 5);

    // Pinch back together to (100, 20): dist = hypot(100, 20)
    const pinchDist = Math.hypot(100, 20);
    const pinch = tracker.move(2, 100, 20);
    expect(pinch!.zoomFactor).toBeCloseTo(spreadDist / pinchDist, 5);
    expect(pinch!.dx).toBeCloseTo(-50, 5);
  });

  it('guards zoomFactor when fingers are nearly touching (dist <= 8)', () => {
    const tracker = new PinchTracker();
    tracker.down(1, 0, 0);
    tracker.down(2, 4, 0); // dist = 4 <= 8

    const res = tracker.move(2, 100, 0);
    expect(res!.zoomFactor).toBe(1);
  });

  it('re-baselines when dropping from three pointers to two and resets on clear', () => {
    const tracker = new PinchTracker();
    tracker.down(1, 0, 0);
    tracker.down(2, 100, 0);
    tracker.down(3, 50, 50);
    expect(tracker.count).toBe(3);
    expect(tracker.move(1, 10, 0)).toBeNull();

    tracker.up(3);
    expect(tracker.count).toBe(2);
    const delta = tracker.move(2, 100, 0);
    expect(delta!.zoomFactor).toBeCloseTo(1, 5);
    expect(delta!.dx).toBeCloseTo(0, 5);

    tracker.clear();
    expect(tracker.count).toBe(0);
  });
});

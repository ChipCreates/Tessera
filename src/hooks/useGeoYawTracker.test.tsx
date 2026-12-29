// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useGeoYawTracker } from './useGeoYawTracker';

describe('useGeoYawTracker', () => {
  let rafQueue: Array<(now: number) => void> = [];
  let nextId = 1;
  let now = 0;

  beforeEach(() => {
    rafQueue = [];
    nextId = 1;
    now = 0;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return nextId++;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const flushRaf = (ms: number) => {
    now += ms;
    const cbs = rafQueue.splice(0, rafQueue.length);
    act(() => {
      for (const cb of cbs) cb(now);
    });
  };

  it('updates yaw while changing and goes idle after settling', () => {
    let currentYaw = 45;
    const mountRef = { current: document.createElement('div') };

    const { result } = renderHook(() =>
      useGeoYawTracker(mountRef, () => currentYaw, true, 32),
    );
    expect(result.current.yawDegrees).toBe(32);

    // First throttled tick emits new yaw
    flushRaf(100);
    expect(result.current.yawDegrees).toBe(45);

    // Unchanged ticks trigger idle cutoff after ~450ms
    flushRaf(100);
    flushRaf(500);
    expect(rafQueue).toHaveLength(0);

    // Waking restarts tracking and picks up new yaw
    currentYaw = 120;
    act(() => {
      result.current.wakeYaw();
    });
    flushRaf(100);
    expect(result.current.yawDegrees).toBe(120);
  });

  it('does not schedule rAF when inactive', () => {
    const mountRef = { current: document.createElement('div') };
    renderHook(() => useGeoYawTracker(mountRef, () => 90, false, 15));
    expect(rafQueue).toHaveLength(0);
  });
});

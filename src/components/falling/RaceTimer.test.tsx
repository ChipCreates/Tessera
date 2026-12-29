// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { BLITZ_DURATION_MS } from '../../game/engine';
import { RaceTimer } from './RaceTimer';

describe('RaceTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('counts up in Sprint mode while running and stops polling when paused', () => {
    const elapsedRef = { current: 1500 };
    const { container, rerender } = render(
      <RaceTimer elapsedRef={elapsedRef} variant="sprint" running={true} />,
    );
    expect(container.textContent).toBe('0:01.5');

    elapsedRef.current = 4200;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(container.textContent).toBe('0:04.2');

    // Pause: future ref updates should not trigger re-renders
    rerender(<RaceTimer elapsedRef={elapsedRef} variant="sprint" running={false} />);
    elapsedRef.current = 9000;
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(container.textContent).toBe('0:04.2');
  });

  it('counts down in Blitz mode and clamps at zero', () => {
    const elapsedRef = { current: BLITZ_DURATION_MS - 3000 };
    const { container } = render(
      <RaceTimer elapsedRef={elapsedRef} variant="blitz" running={true} />,
    );
    expect(container.textContent).toBe('0:03.0');

    elapsedRef.current = BLITZ_DURATION_MS + 2500;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(container.textContent).toBe('0:00.0');
  });
});

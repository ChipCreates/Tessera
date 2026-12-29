import React, { useEffect, useState } from 'react';
import { BLITZ_DURATION_MS, type ClassicVariant } from '../../game/engine';
import { formatRaceTime } from '../../game/stars';

interface RaceTimerProps {
  elapsedRef: React.MutableRefObject<number>;
  variant: ClassicVariant;
  running: boolean;
}

/**
 * Isolated race clock for Sprint 40L & 2-Min Blitz.
 * Polls `elapsedRef` on its own state so the parent FallingBoard never
 * re-renders 10×/sec just to update the timer text.
 */
export const RaceTimer: React.FC<RaceTimerProps> = ({ elapsedRef, variant, running }) => {
  const [ms, setMs] = useState(elapsedRef.current);

  useEffect(() => {
    setMs(elapsedRef.current);
    if (!running || variant === 'marathon') return;
    const id = window.setInterval(() => {
      setMs(elapsedRef.current);
    }, 100);
    return () => window.clearInterval(id);
  }, [elapsedRef, variant, running]);

  const displayMs = variant === 'blitz' ? Math.max(0, BLITZ_DURATION_MS - ms) : ms;
  return <>{formatRaceTime(displayMs)}</>;
};

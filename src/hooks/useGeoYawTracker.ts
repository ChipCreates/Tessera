import { useEffect, useRef, useState } from 'react';

/**
 * Demand-driven camera yaw tracker for Geo 3D scenes.
 * Watches `getYaw()` via rAF only while the user is interacting or the damped
 * camera rig is settling, then goes completely idle after ~450 ms of stillness.
 */
export function useGeoYawTracker(
  mountRef: React.RefObject<HTMLDivElement | null>,
  getYaw: () => number | undefined,
  active: boolean,
  initialYaw = 32,
): {
  yawDegrees: number;
  setYawDegrees: React.Dispatch<React.SetStateAction<number>>;
  wakeYaw: () => void;
} {
  const [yawDegrees, setYawDegrees] = useState(initialYaw);
  const wakeRef = useRef<() => void>(() => {});
  const getYawRef = useRef(getYaw);
  getYawRef.current = getYaw;

  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastEmit = 0;
    let stableSince = 0;
    let running = false;

    const tick = (now: number) => {
      const deg = getYawRef.current();
      if (deg !== undefined && now - lastEmit >= 65) {
        lastEmit = now;
        setYawDegrees((prev) => {
          if (prev === deg) {
            if (stableSince === 0) stableSince = now;
            return prev;
          }
          stableSince = 0;
          return deg;
        });
      }
      if (stableSince !== 0 && now - stableSince >= 450) {
        running = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const wake = () => {
      stableSince = 0;
      if (!running) {
        running = true;
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeRef.current = wake;
    const el = mountRef.current;
    el?.addEventListener('pointermove', wake, { passive: true });
    el?.addEventListener('pointerdown', wake, { passive: true });
    el?.addEventListener('wheel', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
    wake();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      el?.removeEventListener('pointermove', wake);
      el?.removeEventListener('pointerdown', wake);
      el?.removeEventListener('wheel', wake);
      window.removeEventListener('keydown', wake);
      wakeRef.current = () => {};
    };
  }, [mountRef, active]);

  return {
    yawDegrees,
    setYawDegrees,
    wakeYaw: () => wakeRef.current(),
  };
}

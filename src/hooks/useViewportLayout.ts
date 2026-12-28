import { useEffect, useState } from 'react';

const LANDSCAPE_QUERY = '(orientation: landscape) and (min-width: 560px)';

/**
 * Returns true on desktop, tablets in landscape, and phones rotated to landscape.
 * Also reports compactHeight (e.g. phones in landscape <= 500px tall) so side
 * rails and headers tighten cleanly with zero vertical clipping.
 */
export function useViewportLayout(): { isLandscape: boolean; isCompactHeight: boolean } {
  const read = () => {
    if (typeof window === 'undefined') return { isLandscape: true, isCompactHeight: false };
    const isLandscape = window.matchMedia(LANDSCAPE_QUERY).matches;
    const isCompactHeight = window.innerHeight <= 520;
    return { isLandscape, isCompactHeight };
  };

  const [state, setState] = useState(read);

  useEffect(() => {
    const mq = window.matchMedia(LANDSCAPE_QUERY);
    const update = () => setState(read());
    mq.addEventListener('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return state;
}

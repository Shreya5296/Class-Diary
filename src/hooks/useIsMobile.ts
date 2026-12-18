import { useState, useEffect } from 'react';

function checkIsMobile(maxWidth: number): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(`(max-width: ${maxWidth}px)`).matches;
  }
  return typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= maxWidth;
}

export function useIsMobile(maxWidth = 767): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => checkIsMobile(maxWidth));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const update = () => setIsMobile(checkIsMobile(maxWidth));
    update();

    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', update);
        return () => mql.removeEventListener('change', update);
      }
      if (typeof mql.addListener === 'function') {
        mql.addListener(update);
        return () => mql.removeListener(update);
      }
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    return undefined;
  }, [maxWidth]);

  return isMobile;
}

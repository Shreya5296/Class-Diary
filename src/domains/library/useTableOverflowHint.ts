import { RefObject, useEffect, useState } from 'react';

export function useTableOverflowHint(
  scrollRef: RefObject<HTMLElement | null>,
  measureKey?: string | number
): boolean {
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      setIsOverflowing(false);
      return;
    }

    const update = () => {
      const next = el.scrollWidth > el.clientWidth + 1;
      setIsOverflowing((prev) => (prev === next ? prev : next));
    };

    update();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      observer.observe(el);
    }

    const canListenEl = typeof el.addEventListener === 'function';
    if (canListenEl) el.addEventListener('scroll', update, { passive: true });
    const canListenWin = typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (canListenWin) window.addEventListener('resize', update);

    return () => {
      observer?.disconnect();
      if (canListenEl) el.removeEventListener('scroll', update);
      if (canListenWin) window.removeEventListener('resize', update);
    };
  }, [scrollRef, measureKey]);

  return isOverflowing;
}

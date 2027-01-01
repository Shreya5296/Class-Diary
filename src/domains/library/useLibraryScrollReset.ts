import { RefObject, useEffect, useRef } from 'react';

export function useLibraryScrollReset(
  page: number,
  cardRef: RefObject<HTMLElement | null>,
  scrollRef: RefObject<HTMLDivElement | null>
): void {
  const prevPageRef = useRef(page);

  useEffect(() => {
    if (prevPageRef.current === page) return;
    prevPageRef.current = page;

    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    const card = cardRef.current;
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [page]);
}

export function useLibraryStickyTop(
  pageRef: RefObject<HTMLDivElement | null>,
  controlsRef: RefObject<HTMLDivElement | null>
): void {
  useEffect(() => {
    const pageEl = pageRef.current;
    const ctrlEl = controlsRef.current;
    if (!pageEl || !ctrlEl) return;
    const update = () => {
      pageEl.style.setProperty('--lib-sticky-top', `${ctrlEl.offsetHeight}px`);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(ctrlEl);
    return () => observer.disconnect();
  }, [pageRef, controlsRef]);
}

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

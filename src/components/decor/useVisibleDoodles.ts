import { useEffect, useLayoutEffect, RefObject } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface RectBox { left: number; top: number; right: number; bottom: number; }

interface VisibleDoodlesOptions {
  edgeMargin?: number;
  maxCardOverlapRatio?: number;
  maxOverlappingDoodles?: number;
  recheckKey?: unknown;
  containerRects?: RectBox[];
}

export const CONTENT_SELECTOR = '[data-doodle-avoid], [class*="pageHeader"], [class*="logoRow"], [class*="toolbar"], [class*="Toolbar"], [class*="controlsBar"], [class*="tabContainer"], [role="tablist"], form, header, h1, h2, h3, h4, h5, h6, p, span, strong, label, li, td, th, input, select, textarea, button, a';
export const CARD_CONTAINER_SELECTOR = '[data-glass-card], [class*="Card"], [class*="card"], [class*="tableCard"], [class*="tableWrapper"], [class*="emptyState"]';

function intersectRect(a: RectBox, b: RectBox): RectBox {
  return { left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) };
}

function overlapArea(a: RectBox, b: RectBox): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

export function evaluateDoodleVisibility(
  doodleRects: Array<RectBox | null>,
  clip: RectBox,
  cards: RectBox[],
  options: VisibleDoodlesOptions = {}
): boolean[] {
  const margin = options.edgeMargin ?? 28;
  const maxOverlap = options.maxCardOverlapRatio ?? 0;
  const maxOverlappingCount = options.maxOverlappingDoodles ?? 0;
  let overlappingUsed = 0;

  return doodleRects.map((r) => {
    if (!r || r.right - r.left <= 0 || r.bottom - r.top <= 0) return false;
    if (r.left < clip.left + margin || r.right > clip.right - margin) return false;
    if (r.top < clip.top + margin || r.bottom > clip.bottom - margin) return false;
    const area = (r.right - r.left) * (r.bottom - r.top);
    const pad = maxOverlap <= 0 ? 8 : 0;
    let maxRatio = 0;
    for (const c of cards) {
      const padded = pad > 0 ? { left: c.left - pad, top: c.top - pad, right: c.right + pad, bottom: c.bottom + pad } : c;
      const ratio = overlapArea(r, padded) / area;
      if (ratio > maxRatio) maxRatio = ratio;
    }
    if (maxRatio > 0) {
      if (maxOverlap <= 0 || maxRatio > maxOverlap || overlappingUsed >= maxOverlappingCount) return false;
      overlappingUsed += 1;
    }
    if (options.containerRects) {
      for (const c of options.containerRects) {
        if (overlapArea(r, c) > 0) return false;
      }
    }
    return true;
  });
}

function getClipRect(layer: HTMLElement): RectBox {
  let clip: RectBox = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  let cur: HTMLElement | null = layer.parentElement;
  while (cur && cur !== document.documentElement) {
    const cs = getComputedStyle(cur);
    const r = cur.getBoundingClientRect();
    if (cs.overflowX !== 'visible') clip = intersectRect(clip, { ...clip, left: r.left, right: r.right });
    if (cs.overflowY !== 'visible') clip = intersectRect(clip, { ...clip, top: r.top, bottom: r.bottom });
    cur = cur.parentElement;
  }
  return clip;
}

function getRects(layer: HTMLElement, selector: string): RectBox[] {
  const root = layer.closest('main') || document.body;
  return Array.from(root.querySelectorAll<HTMLElement>(selector))
    .filter((el) => el !== layer && !el.contains(layer) && !el.closest('[aria-hidden="true"]'))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0);
}

export function useVisibleDoodles(layerRef: RefObject<HTMLElement | null>, options: VisibleDoodlesOptions = {}): void {
  const { edgeMargin = 28, maxCardOverlapRatio = 0, maxOverlappingDoodles = 0, recheckKey } = options;

  useIsomorphicLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof window === 'undefined') return;

    const update = () => {
      const slots = Array.from(layer.children) as HTMLElement[];
      if (getComputedStyle(layer).display === 'none') {
        slots.forEach((s) => { s.hidden = true; s.style.display = 'none'; s.setAttribute('data-doodle-hidden', 'true'); });
        return;
      }
      slots.forEach((s) => { s.hidden = false; s.style.display = ''; });
      const rects = slots.map((s) => {
        if (getComputedStyle(s).display === 'none') return null;
        const inner = (s.firstElementChild as HTMLElement | null) ?? s;
        const r = inner.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      });
      const visible = evaluateDoodleVisibility(rects, getClipRect(layer), getRects(layer, CONTENT_SELECTOR), {
        edgeMargin, maxCardOverlapRatio, maxOverlappingDoodles,
        containerRects: getRects(layer, CARD_CONTAINER_SELECTOR),
      });
      slots.forEach((s, idx) => {
        const show = visible[idx];
        s.hidden = !show;
        s.style.display = show ? '' : 'none';
        s.setAttribute('data-doodle-hidden', show ? 'false' : 'true');
      });
    };

    let raf = 0;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };

    update();
    window.addEventListener('resize', schedule);
    const scrollers: EventTarget[] = [];
    let p: HTMLElement | null = layer.parentElement;
    while (p && p !== document.documentElement) {
      const ov = getComputedStyle(p).overflowY;
      if (ov === 'auto' || ov === 'scroll') { p.addEventListener('scroll', schedule, { passive: true }); scrollers.push(p); }
      p = p.parentElement;
    }
    const container = layer.closest('main') || layer.parentElement || document.body;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro) { ro.observe(layer); if (container && container !== layer) ro.observe(container); }
    const mo = typeof MutationObserver !== 'undefined' && container
      ? new MutationObserver((mutations) => {
          if (mutations.some((m) => m.target !== layer && !layer.contains(m.target))) schedule();
        })
      : null;
    if (mo && container) mo.observe(container, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      scrollers.forEach((t) => t.removeEventListener('scroll', schedule));
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [layerRef, edgeMargin, maxCardOverlapRatio, maxOverlappingDoodles, recheckKey]);
}

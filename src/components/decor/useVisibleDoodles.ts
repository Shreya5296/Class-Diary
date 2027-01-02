import { useEffect, useLayoutEffect, RefObject } from 'react';
import {
  RectBox,
  overlapArea,
  computeSidebarBand,
  computeRightMarginBand,
  placeDoodleInBand,
  getViewportClip,
  getDomRects,
} from './doodleBands';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface VisibleDoodlesOptions {
  edgeMargin?: number;
  maxCardOverlapRatio?: number;
  maxOverlappingDoodles?: number;
  recheckKey?: unknown;
  containerRects?: RectBox[];
}

export const CONTENT_SELECTOR = '[data-doodle-avoid], [class*="pageHeader"], [class*="logoRow"], [class*="toolbar"], [class*="Toolbar"], [class*="controlsBar"], [class*="tabContainer"], [role="tablist"], form, header, h1, h2, h3, h4, h5, h6, p, span, strong, label, li, td, th, input, select, textarea, button, a';
export const CARD_CONTAINER_SELECTOR = '[data-glass-card], [class*="Card"], [class*="card"], [class*="tableCard"], [class*="tableWrapper"], [class*="emptyState"]';
const SIDEBAR_BLOCKER_SELECTOR = '[class*="sidebarHeader"], [class*="logoRow"], nav a, nav button, [class*="navItem"], [class*="sidebarFooter"], footer, [data-doodle-avoid]';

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
      slots.forEach((s) => { s.hidden = false; s.style.display = ''; s.style.left = ''; s.style.top = ''; });
      const rects = slots.map((s) => {
        if (getComputedStyle(s).display === 'none') return null;
        const r = ((s.firstElementChild as HTMLElement | null) ?? s).getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      });
      const main = layer.closest('main');
      const aside = document.querySelector('aside');
      const asideCs = aside ? getComputedStyle(aside) : null;
      const isTeacherRail = Boolean(aside && asideCs && asideCs.display !== 'none' && Number(asideCs.zIndex || 0) <= 0);
      const clip = getViewportClip(aside, isTeacherRail);
      const contentRoot = main || document.body;
      const contentBlockers = getDomRects(contentRoot, layer, CONTENT_SELECTOR);
      const containerRects = getDomRects(contentRoot, layer, CARD_CONTAINER_SELECTOR);
      const visible = evaluateDoodleVisibility(rects, clip, contentBlockers, {
        edgeMargin, maxCardOverlapRatio, maxOverlappingDoodles, containerRects,
      });

      const bands: Array<{ band: RectBox; blockers: RectBox[]; frac: number }> = [];
      if (isTeacherRail && aside) {
        const sbBlockers = getDomRects(aside, layer, SIDEBAR_BLOCKER_SELECTOR);
        const sbBand = computeSidebarBand(aside.getBoundingClientRect(), sbBlockers, 48, edgeMargin);
        if (sbBand) bands.push({ band: sbBand, blockers: sbBlockers, frac: 0.5 });
      }
      if (main) {
        const mr = main.getBoundingClientRect();
        const rmBand = computeRightMarginBand(mr.right, clip);
        if (rmBand) bands.push({ band: rmBand, blockers: contentBlockers, frac: 0.35 });
      }
      for (const b of bands) {
        const idx = visible.findIndex((v, i) => !v && rects[i] !== null);
        if (idx === -1) break;
        const placed = placeDoodleInBand(rects[idx]!, b.band, b.blockers, edgeMargin, b.frac);
        if (placed) {
          slots[idx].style.left = `${placed.cx}px`;
          slots[idx].style.top = `${placed.cy}px`;
          visible[idx] = true;
        }
      }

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
    const container = layer.closest('main') || layer.parentElement || document.body;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro) { ro.observe(layer); if (container && container !== layer) ro.observe(container); }
    const mo = typeof MutationObserver !== 'undefined' && container
      ? new MutationObserver((mutations) => { if (mutations.some((m) => m.target !== layer && !layer.contains(m.target))) schedule(); })
      : null;
    if (mo && container) mo.observe(container, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [layerRef, edgeMargin, maxCardOverlapRatio, maxOverlappingDoodles, recheckKey]);
}

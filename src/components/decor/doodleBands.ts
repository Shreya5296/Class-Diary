export interface RectBox { left: number; top: number; right: number; bottom: number; }

export function overlapArea(a: RectBox, b: RectBox): number {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0 && h > 0 ? w * h : 0;
}

export function intersectRect(a: RectBox, b: RectBox): RectBox {
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
}

export function computeSidebarBand(
  asideRect: RectBox,
  blockerRects: RectBox[],
  minSize = 48,
  margin = 28
): RectBox | null {
  if (asideRect.right - asideRect.left < minSize + 2 * margin) return null;
  const spans = blockerRects
    .filter((b) => b.right > asideRect.left && b.left < asideRect.right && b.bottom > asideRect.top && b.top < asideRect.bottom)
    .map((b) => ({ top: Math.max(asideRect.top, b.top), bottom: Math.min(asideRect.bottom, b.bottom) }))
    .sort((a, b) => a.top - b.top);

  let cursor = asideRect.top;
  let best: RectBox | null = null;
  let bestH = 0;

  for (const sp of spans) {
    if (sp.top > cursor) {
      const h = sp.top - cursor;
      if (h > bestH) { bestH = h; best = { left: asideRect.left, top: cursor, right: asideRect.right, bottom: sp.top }; }
    }
    if (sp.bottom > cursor) cursor = sp.bottom;
  }
  if (asideRect.bottom > cursor) {
    const h = asideRect.bottom - cursor;
    if (h > bestH) { bestH = h; best = { left: asideRect.left, top: cursor, right: asideRect.right, bottom: asideRect.bottom }; }
  }
  if (!best || bestH < minSize + 2 * margin) return null;
  return best;
}

export function computeRightMarginBand(contentRight: number, clip: RectBox): RectBox | null {
  const width = clip.right - contentRight;
  if (width < 64) return null;
  return { left: contentRight, top: clip.top, right: clip.right, bottom: clip.bottom };
}

export function placeDoodleInBand(
  doodleRect: RectBox,
  band: RectBox,
  blockers: RectBox[],
  margin = 28,
  yFraction = 0.5
): { cx: number; cy: number; rect: RectBox } | null {
  const w = doodleRect.right - doodleRect.left;
  const h = doodleRect.bottom - doodleRect.top;
  if (w <= 0 || h <= 0) return null;
  if (w > (band.right - band.left) - 2 * margin) return null;
  if (h > (band.bottom - band.top) - 2 * margin) return null;

  const cx = (band.left + band.right) / 2;
  const minCy = band.top + margin + h / 2;
  const maxCy = band.bottom - margin - h / 2;
  const cy = minCy + (maxCy - minCy) * yFraction;
  const rect: RectBox = { left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 };

  for (const b of blockers) {
    const padded: RectBox = { left: b.left - 8, top: b.top - 8, right: b.right + 8, bottom: b.bottom + 8 };
    if (overlapArea(rect, padded) > 0) return null;
  }
  return { cx, cy, rect };
}

export function getViewportClip(aside: HTMLElement | null, isTeacherRail: boolean): RectBox {
  const clip: RectBox = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  if (aside && !isTeacherRail) {
    const ar = aside.getBoundingClientRect();
    if (ar.width > 0 && ar.height > 0 && ar.left <= 1) clip.left = Math.max(clip.left, ar.right);
  }
  return clip;
}

export function getDomRects(root: ParentNode, layer: HTMLElement, selector: string): RectBox[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector))
    .filter((el) => el !== layer && !el.contains(layer) && !el.closest('[aria-hidden="true"]'))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0);
}

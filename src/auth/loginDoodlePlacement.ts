import { DoodleKey, DoodlePlacement, DoodleSpec } from './loginDoodleSpecs';
import { Area, Rect, boxDistance, getExtremeBox, getRotatedBox } from './loginDoodleGeometry';

export type { Area, Rect };
export { boxDistance, getExtremeBox, getRotatedBox };

const EDGE_MARGIN = 28;
const EXTREME_EDGE_MARGIN = 16;
const AVOID_CLEARANCE = 40;
const DOODLE_CLEARANCE = 16;
const MAX_TRIES = 60;

function isBoxSafe(
  left: number, top: number, w: number, h: number, rotDeg: number, floatDist: number,
  key: DoodleKey, area: Area, avoidRects: Rect[], placedBoxes: Rect[]
): Rect | null {
  const rest = getRotatedBox(left, top, w, h, rotDeg);
  if (rest.left < EDGE_MARGIN || rest.top < EDGE_MARGIN || rest.right > area.width - EDGE_MARGIN || rest.bottom > area.height - EDGE_MARGIN) {
    return null;
  }
  const ext = getExtremeBox(left, top, w, h, rotDeg, floatDist, key);
  if (ext.left < EXTREME_EDGE_MARGIN || ext.top < EXTREME_EDGE_MARGIN || ext.right > area.width - EXTREME_EDGE_MARGIN || ext.bottom > area.height - EXTREME_EDGE_MARGIN) {
    return null;
  }
  for (const r of avoidRects) {
    if (boxDistance(rest, r) < AVOID_CLEARANCE) return null;
  }
  for (const b of placedBoxes) {
    if (boxDistance(rest, b) < DOODLE_CLEARANCE) return null;
  }
  return rest;
}

const randIn = (random: () => number, min: number, max: number) => min + random() * (max - min);

function getEligibleSpecs(areaWidth: number, specs: DoodleSpec[]): DoodleSpec[] {
  if (areaWidth <= 480) {
    return specs
      .filter((s) => s.key === 'star' || s.key === 'cap')
      .map((s) => ({ ...s, minSize: 46, maxSize: 50 }));
  }
  if (areaWidth <= 900) {
    return specs.filter((s) => ['star', 'cap', 'books', 'bulb'].includes(s.key));
  }
  return specs;
}

export function placeDoodles(
  random: () => number,
  area: Area,
  avoidRects: Rect[],
  specs: DoodleSpec[]
): DoodlePlacement[] {
  if (area.width <= 0 || area.height <= 0) return [];
  const ordered = [...getEligibleSpecs(area.width, specs)].sort((a, b) => b.maxSize - a.maxSize);
  const placements: DoodlePlacement[] = [];
  const placedBoxes: Rect[] = [];

  for (const spec of ordered) {
    const rotDeg = Math.round(randIn(random, -25, 25));
    const floatDurSec = Number(randIn(random, 5, 11).toFixed(2));
    const floatDelaySec = Number(randIn(random, -4, 0).toFixed(2));
    const floatDistPx = Number(randIn(random, 4, 9).toFixed(1));
    const opacity = Number(randIn(random, spec.minOpacity, spec.maxOpacity).toFixed(2));

    let chosen: { left: number; top: number; w: number; h: number; box: Rect } | null = null;
    for (const sizeMode of ['random', 'min'] as const) {
      const w = Math.round(sizeMode === 'random' ? randIn(random, spec.minSize, spec.maxSize) : spec.minSize);
      const h = Math.round(w * spec.aspectRatio);
      if (w + EDGE_MARGIN * 2 > area.width || h + EDGE_MARGIN * 2 > area.height) continue;
      for (let t = 0; t < MAX_TRIES; t++) {
        const left = randIn(random, EDGE_MARGIN, area.width - w - EDGE_MARGIN);
        const top = randIn(random, EDGE_MARGIN, area.height - h - EDGE_MARGIN);
        const box = isBoxSafe(left, top, w, h, rotDeg, floatDistPx, spec.key, area, avoidRects, placedBoxes);
        if (box) {
          chosen = { left, top, w, h, box };
          break;
        }
      }
      if (chosen) break;
    }

    if (chosen) {
      placedBoxes.push(chosen.box);
      placements.push({
        key: spec.key,
        leftPct: Number(((chosen.left / area.width) * 100).toFixed(2)),
        topPct: Number(((chosen.top / area.height) * 100).toFixed(2)),
        width: chosen.w,
        height: chosen.h,
        rotDeg,
        opacity,
        floatDurSec,
        floatDelaySec,
        floatDistPx,
      });
    }
  }
  return placements;
}

export function arePlacementsSafe(placements: DoodlePlacement[], area: Area, avoidRects: Rect[]): boolean {
  if (area.width > 900 && placements.length < 2) return false;
  const placedBoxes: Rect[] = [];
  for (const p of placements) {
    const left = (p.leftPct / 100) * area.width;
    const top = (p.topPct / 100) * area.height;
    const box = isBoxSafe(left, top, p.width, p.height, p.rotDeg, p.floatDistPx, p.key, area, avoidRects, placedBoxes);
    if (!box) return false;
    placedBoxes.push(box);
  }
  return true;
}

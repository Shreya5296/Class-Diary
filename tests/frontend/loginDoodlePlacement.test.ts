import { describe, it, expect } from 'vitest';
import {
  DOODLE_SPECS,
  DoodlePlacement,
  getFallbackLayout,
} from '../../src/auth/loginDoodleSpecs';
import {
  Area,
  Rect,
  boxDistance,
  getExtremeBox,
  getRotatedBox,
  placeDoodles,
} from '../../src/auth/loginDoodlePlacement';

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(min: number, val: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function buildLoginAvoidRects(vw: number, vh: number): Rect[] {
  const iconW = clamp(56, 0.11 * vw, 140);
  const wordW = clamp(150, 0.26 * vw, 340);
  const gap = clamp(8, 0.015 * vw, 16);
  const rowW = Math.min(540, iconW + gap + wordW);
  const rowH = Math.round(iconW);
  const pillW = vw <= 400 ? 202 : 228;
  const pillH = 38;
  const cardW = Math.min(400, vw - 48);
  const cardH = 158;
  const totalH = rowH + 8 + pillH + 20 + cardH;
  const topY = (vh - totalH) / 2;

  return [
    { left: (vw - rowW) / 2, top: topY, right: (vw + rowW) / 2, bottom: topY + rowH },
    { left: (vw - pillW) / 2, top: topY + rowH + 8, right: (vw + pillW) / 2, bottom: topY + rowH + 8 + pillH },
    { left: (vw - cardW) / 2, top: topY + rowH + 8 + pillH + 20, right: (vw + cardW) / 2, bottom: topY + totalH },
  ];
}

const VIEWPORTS: Array<{ name: string; width: number; height: number; tier: 'wide' | 'tablet' | 'phone' }> = [
  { name: '1920x1080', width: 1920, height: 1080, tier: 'wide' },
  { name: '1440x900', width: 1440, height: 900, tier: 'wide' },
  { name: '1366x768', width: 1366, height: 768, tier: 'wide' },
  { name: '1280x720', width: 1280, height: 720, tier: 'wide' },
  { name: '1024x768', width: 1024, height: 768, tier: 'wide' },
  { name: '820x1180', width: 820, height: 1180, tier: 'tablet' },
  { name: '768x1024', width: 768, height: 1024, tier: 'tablet' },
  { name: '414x896', width: 414, height: 896, tier: 'phone' },
  { name: '375x812', width: 375, height: 812, tier: 'phone' },
  { name: '320x568', width: 320, height: 568, tier: 'phone' },
];

describe('v93 Follow-up 8: Login doodle random safe placement', () => {
  for (const vp of VIEWPORTS) {
    it(`satisfies all safety & range invariants across 500 seeds at ${vp.name}`, () => {
      const area: Area = { width: vp.width, height: vp.height };
      const avoid = buildLoginAvoidRects(vp.width, vp.height);
      const specByKey = new Map(DOODLE_SPECS.map((s) => [s.key, s]));

      for (let seed = 1; seed <= 500; seed++) {
        const placed: DoodlePlacement[] = placeDoodles(makeSeededRandom(seed), area, avoid, DOODLE_SPECS);

        if (vp.tier === 'wide') expect(placed.length).toBe(8);
        else if (vp.tier === 'tablet') expect(placed.length).toBeLessThanOrEqual(4);
        else expect(placed.length).toBeLessThanOrEqual(2);

        const boxes: Rect[] = [];
        for (const p of placed) {
          const spec = specByKey.get(p.key)!;
          const minW = vp.tier === 'phone' ? 46 : spec.minSize;
          const maxW = vp.tier === 'phone' ? 50 : spec.maxSize;
          expect(p.width).toBeGreaterThanOrEqual(minW);
          expect(p.width).toBeLessThanOrEqual(maxW);
          expect(p.rotDeg).toBeGreaterThanOrEqual(-25);
          expect(p.rotDeg).toBeLessThanOrEqual(25);
          expect(p.opacity).toBeGreaterThanOrEqual(0.45);
          expect(p.opacity).toBeLessThanOrEqual(0.75);
          expect(p.floatDurSec).toBeGreaterThanOrEqual(5);
          expect(p.floatDurSec).toBeLessThanOrEqual(11);
          expect(p.floatDelaySec).toBeGreaterThanOrEqual(-4);
          expect(p.floatDelaySec).toBeLessThanOrEqual(0);
          expect(p.floatDistPx).toBeGreaterThanOrEqual(4);
          expect(p.floatDistPx).toBeLessThanOrEqual(9);

          const left = (p.leftPct / 100) * area.width;
          const top = (p.topPct / 100) * area.height;
          const rest = getRotatedBox(left, top, p.width, p.height, p.rotDeg);
          expect(rest.left).toBeGreaterThanOrEqual(27.5);
          expect(rest.top).toBeGreaterThanOrEqual(27.5);
          expect(rest.right).toBeLessThanOrEqual(area.width - 27.5);
          expect(rest.bottom).toBeLessThanOrEqual(area.height - 27.5);

          const ext = getExtremeBox(left, top, p.width, p.height, p.rotDeg, p.floatDistPx, p.key);
          expect(ext.left).toBeGreaterThanOrEqual(15.5);
          expect(ext.top).toBeGreaterThanOrEqual(15.5);
          expect(ext.right).toBeLessThanOrEqual(area.width - 15.5);
          expect(ext.bottom).toBeLessThanOrEqual(area.height - 15.5);

          for (const a of avoid) {
            expect(boxDistance(rest, a)).toBeGreaterThanOrEqual(39.5);
          }
          for (const other of boxes) {
            expect(boxDistance(rest, other)).toBeGreaterThanOrEqual(15.5);
          }
          boxes.push(rest);
        }
      }
    });
  }

  it('produces identical layouts for the same seed and different layouts for different seeds', () => {
    const area: Area = { width: 1280, height: 720 };
    const avoid = buildLoginAvoidRects(1280, 720);
    const a1 = placeDoodles(makeSeededRandom(42), area, avoid, DOODLE_SPECS);
    const a2 = placeDoodles(makeSeededRandom(42), area, avoid, DOODLE_SPECS);
    const b = placeDoodles(makeSeededRandom(99), area, avoid, DOODLE_SPECS);

    expect(a1).toEqual(a2);
    expect(a1.map((d) => [d.leftPct, d.topPct])).not.toEqual(b.map((d) => [d.leftPct, d.topPct]));
  });

  it('returns safe fallback layout when area is too tight or placement throws', () => {
    const tiny = placeDoodles(makeSeededRandom(1), { width: 100, height: 100 }, [], DOODLE_SPECS);
    expect(tiny).toHaveLength(0);
    const wideFallback = getFallbackLayout(1280);
    expect(wideFallback).toHaveLength(8);
    expect(getFallbackLayout(820)).toHaveLength(4);
    expect(getFallbackLayout(375)).toHaveLength(2);
  });
});

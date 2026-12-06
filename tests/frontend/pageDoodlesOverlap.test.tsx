import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PageDoodles } from '../../src/components/decor/PageDoodles';
import { DOODLE_SCALE, SIZE_STEPS, pickDoodleTilts, shuffleDoodles, DOODLE_IDS, DoodleId } from '../../src/auth/loginDoodleShuffle';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Rect { x: number; y: number; w: number; h: number; }

function rotatedInnerBox(slotX: number, slotY: number, slotSize: number, id: DoodleId, tiltDeg: number, sizeStep: number): Rect {
  const eff = slotSize * 0.85 * DOODLE_SCALE[id] * sizeStep;
  const rad = (Math.abs(tiltDeg) * Math.PI) / 180;
  const rw = eff * (Math.cos(rad) + Math.sin(rad));
  const cx = slotX + slotSize / 2;
  const cy = slotY + slotSize / 2;
  return { x: cx - rw / 2, y: cy - rw / 2, w: rw, h: rw };
}

function boxDist(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
}

const VIEWPORTS = [
  { name: '1920x1080', w: 1920, h: 1080 },
  { name: '1440x900', w: 1440, h: 900 },
  { name: '1280x720', w: 1280, h: 720 },
  { name: '1024x768', w: 1024, h: 768 },
  { name: '768x1024', w: 768, h: 1024 },
  { name: '375x812', w: 375, h: 812 },
];

describe('PageDoodles (Settings empty-space doodle placement)', () => {
  it('renders 4 unique doodles inside an aria-hidden non-interactive band', () => {
    const html = renderToString(React.createElement(PageDoodles, { random: mulberry32(42) }));
    expect(html).toContain('aria-hidden="true"');
    const matches = [...html.matchAll(/data-doodle="([^"]+)"/g)].map((m) => m[1]);
    expect(matches).toHaveLength(4);
    expect(new Set(matches).size).toBe(4);
    const css = readFileSync(resolve(process.cwd(), 'src/components/decor/pageDoodles.module.css'), 'utf8');
    expect(css).toContain('pointer-events: none');
    expect(css).toContain('margin-top: 32px');
  });

  it('maintains 0px overlap with content cards (>=28px clear) and siblings across 6 viewports x 20 seeds', () => {
    for (const vp of VIEWPORTS) {
      if (vp.w < 640) continue; // hidden on <640px per pageDoodles.module.css
      const sidebarW = vp.w > 900 ? 240 : 0;
      const contentW = Math.min(1320, vp.w - sidebarW) - 48;
      const visibleCount = vp.w < 900 ? 3 : 4;
      const leftPcts = vp.w < 900 ? [0.07, 0.41, 0.74] : [0.06, 0.31, 0.57, 0.82];
      const topOffsets = vp.w < 900 ? [16, 26, 14] : [14, 28, 10, 24];
      const formBottom = 0; // band starts at y = +32 below form
      const cardRect: Rect = { x: 0, y: -320, w: contentW, h: 320 };

      for (let seed = 1; seed <= 20; seed++) {
        const rng = mulberry32(seed);
        const ids = shuffleDoodles(DOODLE_IDS, rng).slice(0, visibleCount);
        const tilts = pickDoodleTilts(visibleCount, rng);
        const sizes = shuffleDoodles(SIZE_STEPS, rng).slice(0, visibleCount);
        const boxes = ids.map((id, i) =>
          rotatedInnerBox(leftPcts[i] * contentW, formBottom + 32 + topOffsets[i], 108, id, tilts[i], sizes[i]),
        );
        for (const box of boxes) {
          expect(boxDist(box, cardRect)).toBeGreaterThanOrEqual(28);
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.w).toBeLessThanOrEqual(contentW + 1);
        }
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            expect(boxDist(boxes[i], boxes[j])).toBeGreaterThanOrEqual(16);
          }
        }
      }
    }
  });
});

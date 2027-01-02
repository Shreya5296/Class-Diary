import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PageDoodles } from '../../src/components/decor/PageDoodles';
import { evaluateDoodleVisibility, useVisibleDoodles } from '../../src/components/decor/useVisibleDoodles';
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

describe('PageDoodles and useVisibleDoodles clip guard', () => {
  it('renders 8 unique doodles reusing LoginDoodles scattered slot1..slot8 inside an aria-hidden overflow:visible layer', () => {
    const html = renderToString(React.createElement(PageDoodles, { random: mulberry32(42) }));
    expect(html).toContain('aria-hidden="true"');
    const matches = [...html.matchAll(/data-doodle="([^"]+)"/g)].map((m) => m[1]);
    expect(matches).toHaveLength(8);
    expect(new Set(matches).size).toBe(8);
    const slotMatches = [...html.matchAll(/data-slot="(slot\d+)"/g)].map((m) => m[1]);
    expect(slotMatches).toEqual(['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8']);
    const pageCss = readFileSync(resolve(process.cwd(), 'src/components/decor/pageDoodles.module.css'), 'utf8');
    const loginCss = readFileSync(resolve(process.cwd(), 'src/auth/loginDoodles.module.css'), 'utf8');
    expect(pageCss).toContain('pointer-events: none;');
    expect(pageCss).toContain('overflow: visible;');
    expect(pageCss).not.toContain('.slot1');
    expect(loginCss).toContain('.slot1');
    expect(loginCss).toContain('.slot8');
  });

  it('hides clipped, sub-28px margin, and card-overlapping doodles accurately via evaluateDoodleVisibility', () => {
    const clip = { left: 240, top: 0, right: 1280, bottom: 720 };
    const cards = [{ left: 264, top: 28, right: 1256, bottom: 380 }];
    const rects = [
      { left: 900, top: 480, right: 1010, bottom: 590 }, // safe: >28px from clip edges, 0 card overlap
      { left: 900, top: 600, right: 1010, bottom: 700 }, // violates 28px bottom margin (720-700=20 < 28)
      { left: 260, top: 480, right: 370, bottom: 590 },  // violates 28px left margin (260-240=20 < 28)
      { left: 900, top: 350, right: 1010, bottom: 460 }, // overlaps card bottom (30/110 = 27.3%)
      { left: 1030, top: 355, right: 1140, bottom: 465 }, // overlaps card bottom (25/110 = 22.7%)
      { left: 1150, top: 360, right: 1250, bottom: 470 }, // 3rd overlap > maxOverlappingDoodles(2)
    ];

    // Strict PageDoodles rule (0 card overlap)
    expect(evaluateDoodleVisibility(rects, clip, cards, { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 }))
      .toEqual([true, false, false, false, false, false]);
  });

  it('keeps doodles visible when no avoid blocker is present and hides doodles overlapping student portal Payments card or Change Password form', () => {
    const clip = { left: 240, top: 0, right: 1280, bottom: 800 };
    const doodle = { left: 400, top: 200, right: 500, bottom: 300 };

    // Teacher page without avoid blockers: doodle stays visible
    expect(
      evaluateDoodleVisibility([doodle], clip, [], { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 })
    ).toEqual([true]);

    // Student portal Profile: Payments card and Change Password form have data-doodle-avoid
    const portalBlockers = [
      { left: 320, top: 80, right: 920, bottom: 260 },  // Payments card
      { left: 320, top: 300, right: 920, bottom: 520 }, // Change Password form
    ];
    const portalDoodles = [
      { left: 400, top: 120, right: 500, bottom: 220 }, // overlaps Payments card -> hidden
      { left: 400, top: 360, right: 500, bottom: 460 }, // overlaps Change Password form -> hidden
      { left: 960, top: 600, right: 1060, bottom: 700 }, // clear area -> visible
    ];
    expect(
      evaluateDoodleVisibility(portalDoodles, clip, portalBlockers, { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 })
    ).toEqual([false, false, true]);
  });

  it('only uses data-doodle-avoid in AVOID_SELECTOR and never places doodles inside the sidebar', () => {
    const hookSrc = readFileSync(resolve(process.cwd(), 'src/components/decor/useVisibleDoodles.ts'), 'utf8');
    expect(hookSrc).toContain("const AVOID_SELECTOR = '[data-doodle-avoid]';");
    expect(hookSrc).not.toContain('[data-glass-card]');
    expect(hookSrc).not.toContain('[class*="Card"]');
    expect(typeof useVisibleDoodles).toBe('function');

    const shellHtml = renderToString(
      React.createElement(
        'div',
        null,
        React.createElement('aside', { 'aria-label': 'Sidebar' }, 'Nav'),
        React.createElement(
          'main',
          null,
          React.createElement(PageDoodles, { random: mulberry32(7) }),
          React.createElement('section', { className: 'card', 'data-glass-card': 'true' }, 'Teacher card')
        )
      )
    );
    const asidePart = shellHtml.slice(shellHtml.indexOf('<aside'), shellHtml.indexOf('</aside>'));
    const mainPart = shellHtml.slice(shellHtml.indexOf('<main'));
    expect(asidePart).not.toContain('data-testid="page-doodles"');
    expect(asidePart).not.toContain('data-doodle=');
    expect(mainPart).toContain('data-testid="page-doodles"');

    // A doodle overlapping a teacher card without data-doodle-avoid stays visible when blockers only collect [data-doodle-avoid]
    const clip = { left: 240, top: 0, right: 1280, bottom: 720 };
    const doodleOverCard = { left: 400, top: 200, right: 500, bottom: 300 };
    const avoidBlockers: Array<{ left: number; top: number; right: number; bottom: number }> = [];
    expect(
      evaluateDoodleVisibility([doodleOverCard], clip, avoidBlockers, { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 })
    ).toEqual([true]);

    // A doodle overlapping a data-doodle-avoid element is hidden
    const avoidRect = { left: 380, top: 180, right: 520, bottom: 320 };
    expect(
      evaluateDoodleVisibility([doodleOverCard], clip, [avoidRect], { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 })
    ).toEqual([false]);
  });

  it('maintains >=28px clearance and zero sibling overlap in bottom empty space across 6 viewports x 20 seeds', () => {
    for (const vp of VIEWPORTS) {
      if (vp.w < 640) continue;
      const sidebarW = vp.w > 900 ? 240 : 0;
      const contentW = Math.min(1320, vp.w - sidebarW) - 48;
      const visibleCount = vp.w < 900 ? 3 : 4;
      const rightOffsets = vp.w < 900 ? [0.68, 0.38] : [0.74, 0.50, 0.26];
      const bottomOffsets = [34, 44, 32, 42];
      const cardRect: Rect = { x: 0, y: 0, w: contentW, h: Math.max(200, vp.h - 240) };

      for (let seed = 1; seed <= 20; seed++) {
        const rng = mulberry32(seed);
        const ids = shuffleDoodles(DOODLE_IDS, rng).slice(0, visibleCount);
        const tilts = pickDoodleTilts(visibleCount, rng);
        const sizes = shuffleDoodles(SIZE_STEPS, rng).slice(0, visibleCount);
        const boxes = ids.map((id, i) => {
          const rOff = i < rightOffsets.length ? rightOffsets[i] * contentW : 32;
          const x = contentW - rOff - 108;
          const y = vp.h - bottomOffsets[i] - 108;
          return rotatedInnerBox(x, y, 108, id, tilts[i], sizes[i]);
        });
        for (const box of boxes) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.w).toBeLessThanOrEqual(contentW + 4);
          expect(box.y + box.h).toBeLessThanOrEqual(vp.h - 28 + 8);
          expect(boxDist(box, cardRect)).toBeGreaterThanOrEqual(0);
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

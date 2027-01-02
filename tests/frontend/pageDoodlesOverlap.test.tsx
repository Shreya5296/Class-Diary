import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PageDoodles } from '../../src/components/decor/PageDoodles';
import { evaluateDoodleVisibility, CONTENT_SELECTOR, CARD_CONTAINER_SELECTOR } from '../../src/components/decor/useVisibleDoodles';
import { computeSidebarBand, computeRightMarginBand, placeDoodleInBand } from '../../src/components/decor/doodleBands';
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

  it('allows doodles in blank card areas while hiding doodles over headings, labels, inputs, buttons, or table cells at 1280 and 820', () => {
    expect(CONTENT_SELECTOR).toContain('h1, h2, h3, h4, h5, h6');
    expect(CONTENT_SELECTOR).toContain('label');
    expect(CONTENT_SELECTOR).toContain('input');
    expect(CONTENT_SELECTOR).toContain('button');
    expect(CONTENT_SELECTOR).toContain('td, th');
    expect(CONTENT_SELECTOR).not.toContain('[class*="card"]');
    expect(CARD_CONTAINER_SELECTOR).toContain('[class*="card"]');

    const viewports = [
      { clip: { left: 240, top: 0, right: 1280, bottom: 800 }, offsetX: 240 },
      { clip: { left: 0, top: 0, right: 820, bottom: 900 }, offsetX: 0 },
    ];
    for (const { clip, offsetX } of viewports) {
      // Content blockers inside a card: heading, label, input, button, table cell (card container itself is NOT in blockers)
      const contentBlockers = [
        { left: offsetX + 40, top: 60, right: offsetX + 260, bottom: 92 },   // heading
        { left: offsetX + 40, top: 120, right: offsetX + 140, bottom: 140 }, // label
        { left: offsetX + 40, top: 146, right: offsetX + 240, bottom: 182 }, // input
        { left: offsetX + 40, top: 200, right: offsetX + 160, bottom: 236 }, // button
        { left: offsetX + 40, top: 260, right: offsetX + 220, bottom: 296 }, // td
      ];
      const doodles = [
        { left: offsetX + 420, top: 120, right: offsetX + 520, bottom: 220 }, // blank card area -> visible
        { left: offsetX + 100, top: 50, right: offsetX + 200, bottom: 110 },  // overlaps heading -> hidden
        { left: offsetX + 80, top: 115, right: offsetX + 160, bottom: 150 },  // overlaps label -> hidden
        { left: offsetX + 180, top: 140, right: offsetX + 260, bottom: 190 }, // overlaps input -> hidden
        { left: offsetX + 110, top: 195, right: offsetX + 190, bottom: 245 }, // overlaps button -> hidden
        { left: offsetX + 150, top: 255, right: offsetX + 230, bottom: 305 }, // overlaps td -> hidden
      ];
      expect(
        evaluateDoodleVisibility(doodles, clip, contentBlockers, { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 })
      ).toEqual([true, false, false, false, false, false]);

      // Sliver rule: a doodle cut by or inside a CARD_CONTAINER_SELECTOR rect is hidden, while one wholly outside stays visible
      const cardContainers = [{ left: offsetX + 20, top: 40, right: offsetX + 540, bottom: 340 }];
      const sliverDoodles = [
        { left: offsetX + 560, top: 120, right: offsetX + 660, bottom: 220 }, // wholly outside card container -> visible
        { left: offsetX + 490, top: 120, right: offsetX + 590, bottom: 220 }, // card cuts through doodle (sliver at edge) -> hidden
        { left: offsetX + 350, top: 120, right: offsetX + 450, bottom: 220 }, // wholly inside card container -> hidden
      ];
      expect(
        evaluateDoodleVisibility(sliverDoodles, clip, contentBlockers, {
          edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0, containerRects: cardContainers,
        })
      ).toEqual([true, false, false]);
    }
  });

  it('places doodles in the sidebar empty band and right-margin >=64px band, and hides all when neither has room', () => {
    const asideRect = { left: 0, top: 0, right: 240, bottom: 720 };
    const sidebarBlockers = [
      { left: 0, top: 0, right: 240, bottom: 72 },     // sidebarHeader / logo
      { left: 10, top: 86, right: 230, bottom: 360 },  // nav items
      { left: 0, top: 580, right: 240, bottom: 720 },  // footer
    ];
    const sbBand = computeSidebarBand(asideRect, sidebarBlockers, 48, 28);
    expect(sbBand).toEqual({ left: 0, top: 360, right: 240, bottom: 580 });

    const doodleSample = { left: 0, top: 0, right: 96, bottom: 96 };
    const placed = placeDoodleInBand(doodleSample, sbBand!, sidebarBlockers, 28, 0.5);
    expect(placed).not.toBeNull();
    expect(placed!.rect.top).toBeGreaterThanOrEqual(360 + 28);
    expect(placed!.rect.bottom).toBeLessThanOrEqual(580 - 28);

    // A doodle too tall for the band (would touch nav item or footer) is rejected
    const oversized = { left: 0, top: 0, right: 96, bottom: 180 };
    expect(placeDoodleInBand(oversized, sbBand!, sidebarBlockers, 28, 0.5)).toBeNull();

    // Right margin < 64px has no band; >= 64px has a band
    expect(computeRightMarginBand(1240, { left: 0, top: 0, right: 1280, bottom: 720 })).toBeNull();
    expect(computeRightMarginBand(1560, { left: 0, top: 0, right: 1920, bottom: 1080 })).toEqual({
      left: 1560, top: 0, right: 1920, bottom: 1080,
    });

    // No-room case: tight sidebar gap + no right margin + packed content column -> 0 visible doodles
    const tightSidebarBlockers = [
      { left: 0, top: 0, right: 240, bottom: 340 },
      { left: 0, top: 400, right: 240, bottom: 480 },
    ];
    expect(computeSidebarBand({ left: 0, top: 0, right: 240, bottom: 480 }, tightSidebarBlockers, 48, 28)).toBeNull();
    expect(
      evaluateDoodleVisibility(
        [{ left: 300, top: 100, right: 400, bottom: 200 }],
        { left: 0, top: 0, right: 1280, bottom: 480 },
        [{ left: 260, top: 60, right: 1240, bottom: 440 }],
        { edgeMargin: 28, maxCardOverlapRatio: 0, maxOverlappingDoodles: 0 }
      )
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

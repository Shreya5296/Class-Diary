import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  DOODLE_IDS,
  SIZE_STEPS,
  pickDoodleTilts,
  shuffleDoodles,
} from '../../src/auth/loginDoodleShuffle';
import { LoginDoodles } from '../../src/auth/LoginDoodles';
import {
  PHONE_SLOTS,
  TABLET_SLOTS,
  WIDE_SLOTS,
  getVisibleSlotsForViewport,
} from '../../src/auth/loginDoodleSlotGeometry';

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const boxDist = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, b.left - a.right, a.left - b.right), Math.max(0, b.top - a.bottom, a.top - b.bottom));

const clamp = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));

function rotatedInnerBox(slotLeft: number, slotTop: number, cellSize: number, rotDeg: number, scale: number): Box {
  const w = cellSize * 0.85 * scale;
  const rad = (Math.abs(rotDeg) * Math.PI) / 180;
  const rw = w * (Math.cos(rad) + Math.sin(rad));
  const cx = slotLeft + cellSize / 2;
  const cy = slotTop + cellSize / 2;
  return { left: cx - rw / 2, top: cy - rw / 2, right: cx + rw / 2, bottom: cy + rw / 2 };
}

function buildAvoidBoxes(vw: number, vh: number): Box[] {
  const iconW = clamp(56, 0.11 * vw, 140);
  const wordW = clamp(150, 0.26 * vw, 340);
  const gap = clamp(8, 0.015 * vw, 16);
  const rowW = Math.min(540, iconW + gap + wordW);
  const rowH = Math.round(iconW);
  const cardW = Math.min(400, vw - 48);
  const cardH = vw <= 480 ? 195 : 210;
  const totalH = rowH + 16 + cardH;
  const topY = (vh - totalH) / 2;
  return [
    { left: (vw - rowW) / 2, top: topY, right: (vw + rowW) / 2, bottom: topY + rowH },
    { left: (vw - cardW) / 2, top: topY + rowH + 16, right: (vw + cardW) / 2, bottom: topY + totalH },
  ];
}

describe('v93 Follow-up 9 FINAL: Centered equal-cell slots, random size steps & geometry', () => {
  it('shuffleDoodles & SIZE_STEPS assign distinct orders and size steps across 1200 seeds and render per slot', () => {
    const first = shuffleDoodles(DOODLE_IDS, makeSeededRandom(1));
    const repeat = shuffleDoodles(DOODLE_IDS, makeSeededRandom(1));
    expect(first).toEqual(repeat);

    const distinctOrders = new Set<string>();
    const distinctSteps = new Set<string>();
    const slot1Steps = new Set<number>();
    const slot7Steps = new Set<number>();

    for (let seed = 1; seed <= 1200; seed++) {
      const r = makeSeededRandom(seed);
      const order = shuffleDoodles(DOODLE_IDS, r);
      const tilts = pickDoodleTilts(DOODLE_IDS.length, r);
      const steps = shuffleDoodles(SIZE_STEPS, r);
      expect(order).toHaveLength(8);
      expect(new Set(order).size).toBe(8);
      expect(steps).toHaveLength(8);
      expect(new Set(steps).size).toBe(8);
      for (const id of DOODLE_IDS) expect(order).toContain(id);
      for (const s of SIZE_STEPS) expect(steps).toContain(s);
      for (const t of tilts) {
        expect(t).toBeGreaterThanOrEqual(-25);
        expect(t).toBeLessThanOrEqual(25);
      }
      distinctOrders.add(order.join(','));
      distinctSteps.add(steps.join(','));
      slot1Steps.add(steps[0]);
      slot7Steps.add(steps[6]);
    }
    expect(distinctOrders.size).toBeGreaterThan(500);
    expect(distinctSteps.size).toBeGreaterThan(500);
    expect(slot1Steps.size).toBeGreaterThanOrEqual(6);
    expect(slot7Steps.size).toBeGreaterThanOrEqual(6);

    const renderedSlot1Steps = new Set<string>();
    const renderedSlot7Steps = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const html = renderToString(React.createElement(LoginDoodles, { random: makeSeededRandom(seed) }));
      const m1 = html.match(/data-slot="slot1"[^>]*><div[^>]*--doodle-size-step:([0-9.]+)/);
      const m7 = html.match(/data-slot="slot7"[^>]*><div[^>]*--doodle-size-step:([0-9.]+)/);
      if (m1) renderedSlot1Steps.add(m1[1]);
      if (m7) renderedSlot7Steps.add(m7[1]);
    }
    expect(renderedSlot1Steps.size).toBeGreaterThanOrEqual(3);
    expect(renderedSlot7Steps.size).toBeGreaterThanOrEqual(3);

    for (const s of WIDE_SLOTS) {
      expect(s.size).toBe(110);
      expect(s.opacity).toBeGreaterThanOrEqual(0.55);
      expect(s.opacity).toBeLessThanOrEqual(0.75);
    }
    for (const s of TABLET_SLOTS) expect(s.size).toBe(90);
    for (const s of PHONE_SLOTS) expect(s.size).toBe(60);
  });

  const sizes: Array<{ name: string; w: number; h: number; expectedCount: number }> = [
    { name: '1920x1080', w: 1920, h: 1080, expectedCount: 8 },
    { name: '1440x900', w: 1440, h: 900, expectedCount: 8 },
    { name: '1366x768', w: 1366, h: 768, expectedCount: 8 },
    { name: '1280x720', w: 1280, h: 720, expectedCount: 8 },
    { name: '1024x768', w: 1024, h: 768, expectedCount: 6 },
    { name: '820x1180', w: 820, h: 1180, expectedCount: 4 },
    { name: '768x1024', w: 768, h: 1024, expectedCount: 4 },
    { name: '414x896', w: 414, h: 896, expectedCount: 2 },
    { name: '375x812', w: 375, h: 812, expectedCount: 2 },
    { name: '320x568', w: 320, h: 568, expectedCount: 2 },
    { name: '320x500 (short)', w: 320, h: 500, expectedCount: 0 },
  ];

  for (const s of sizes) {
    it(`all visible slots clear edges, extremes, each other, and taller card at MAX step 1.1 at ${s.name}`, () => {
      const slots = getVisibleSlotsForViewport(s.w, s.h);
      expect(slots).toHaveLength(s.expectedCount);
      const avoid = buildAvoidBoxes(s.w, s.h);
      const boxes: Box[] = [];

      for (const slot of slots) {
        const raw = slot.resolveBox(s.w, s.h);
        const rest = rotatedInnerBox(raw.left, raw.top, raw.size, 25, 1.1);
        expect(rest.left).toBeGreaterThanOrEqual(20);
        expect(rest.top).toBeGreaterThanOrEqual(28);
        expect(rest.right).toBeLessThanOrEqual(s.w - 20);
        expect(rest.bottom).toBeLessThanOrEqual(s.h - 28);

        const extremeUp = rotatedInnerBox(raw.left, raw.top, raw.size, 25, 1.1 * 1.15);
        expect(extremeUp.left).toBeGreaterThanOrEqual(16);
        expect(extremeUp.top - slot.floatDistPx - 18).toBeGreaterThanOrEqual(15.5);
        expect(extremeUp.right).toBeLessThanOrEqual(s.w - 16);
        expect(extremeUp.bottom).toBeLessThanOrEqual(s.h - 16);

        for (const a of avoid) {
          expect(boxDist(rest, a)).toBeGreaterThanOrEqual(40);
        }
        for (const prev of boxes) {
          expect(boxDist(rest, prev)).toBeGreaterThan(0);
        }
        boxes.push(rest);
      }
    });
  }
});

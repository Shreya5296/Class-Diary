export interface SlotBox {
  slot: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  size: number;
}

export interface SlotSpec {
  slot: string;
  size: number;
  opacity: number;
  floatDurSec: number;
  floatDelaySec: number;
  floatDistPx: number;
  resolveBox: (vw: number, vh: number) => SlotBox;
}

const makeCenteredBox = (slot: string, cx: number, cy: number, size: number): SlotBox => ({
  slot,
  left: cx - size / 2,
  top: cy - size / 2,
  right: cx + size / 2,
  bottom: cy + size / 2,
  size,
});

export const WIDE_SLOTS: SlotSpec[] = [
  { slot: 'slot1', size: 110, opacity: 0.75, floatDurSec: 7.4, floatDelaySec: -0.4, floatDistPx: 7,
    resolveBox: (vw, vh) => makeCenteredBox('slot1', Math.max(100, 0.08 * vw), Math.max(122, 0.16 * vh), 110) },
  { slot: 'slot2', size: 110, opacity: 0.72, floatDurSec: 8.8, floatDelaySec: -1.7, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot2', vw - Math.max(100, 0.10 * vw), Math.max(122, 0.15 * vh), 110) },
  { slot: 'slot3', size: 110, opacity: 0.68, floatDurSec: 9.6, floatDelaySec: -3.1, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot3', Math.max(100, 0.07 * vw), Math.max(122, 0.56 * vh), 110) },
  { slot: 'slot4', size: 110, opacity: 0.65, floatDurSec: 10.4, floatDelaySec: -3.8, floatDistPx: 7,
    resolveBox: (vw, vh) => makeCenteredBox('slot4', vw - Math.max(100, 0.07 * vw), Math.max(122, 0.60 * vh), 110) },
  { slot: 'slot5', size: 110, opacity: 0.58, floatDurSec: 6.1, floatDelaySec: -2.3, floatDistPx: 5,
    resolveBox: (vw, vh) => makeCenteredBox('slot5', Math.max(100, 0.21 * vw), Math.max(122, 0.34 * vh), 110) },
  { slot: 'slot6', size: 110, opacity: 0.60, floatDurSec: 5.5, floatDelaySec: -0.9, floatDistPx: 6.5,
    resolveBox: (vw, vh) => makeCenteredBox('slot6', vw - Math.max(100, 0.21 * vw), Math.max(122, 0.38 * vh), 110) },
  { slot: 'slot7', size: 110, opacity: 0.55, floatDurSec: 8.1, floatDelaySec: -2.9, floatDistPx: 4,
    resolveBox: (vw, vh) => makeCenteredBox('slot7', Math.max(100, 0.16 * vw), vh - Math.max(98, 0.15 * vh), 110) },
  { slot: 'slot8', size: 110, opacity: 0.70, floatDurSec: 6.7, floatDelaySec: -1.2, floatDistPx: 7,
    resolveBox: (vw, vh) => makeCenteredBox('slot8', vw - Math.max(100, 0.17 * vw), vh - Math.max(98, 0.13 * vh), 110) },
];

export const MID_SLOTS: SlotSpec[] = WIDE_SLOTS.filter((s) => s.slot !== 'slot5' && s.slot !== 'slot6');

export const TABLET_SLOTS: SlotSpec[] = [
  { ...WIDE_SLOTS[0], size: 90, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot1', Math.max(86, 0.11 * vw), Math.max(110, 0.12 * vh), 90) },
  { ...WIDE_SLOTS[1], size: 90, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot2', vw - Math.max(86, 0.12 * vw), Math.max(110, 0.125 * vh), 90) },
  { ...WIDE_SLOTS[2], size: 90, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot3', Math.max(86, 0.12 * vw), vh - Math.max(88, 0.13 * vh), 90) },
  { ...WIDE_SLOTS[3], size: 90, floatDistPx: 6,
    resolveBox: (vw, vh) => makeCenteredBox('slot4', vw - Math.max(86, 0.11 * vw), vh - Math.max(88, 0.12 * vh), 90) },
];

export const PHONE_SLOTS: SlotSpec[] = [
  { ...WIDE_SLOTS[0], size: 60, floatDistPx: 5,
    resolveBox: (vw, vh) => makeCenteredBox('slot1', Math.max(66, 0.19 * vw), Math.max(92, 0.13 * vh), 60) },
  { ...WIDE_SLOTS[1], size: 60, floatDistPx: 5,
    resolveBox: (vw, vh) => makeCenteredBox('slot2', vw - Math.max(66, 0.19 * vw), Math.max(92, 0.13 * vh), 60) },
];

export const WORDMARK_ASPECT_RATIO = 150 / 560; // public/icons/wordmark-login.png (560x150)

export const LOGIN_CARD_HEIGHT = {
  desktop: 200,
  phone: 190,
  errorExtra: 55,
} as const;

export const LOGIN_BLOCK_SHIFT = {
  vhPercent: 5,
  maxPx: 48,
  minWidthAbovePhone: 481,
  minHeightAboveShort: 601,
} as const;

export const LOGIN_BLOCK_SHIFT_CSS =
  `calc(-1 * clamp(0px, ${LOGIN_BLOCK_SHIFT.vhPercent}vh, ${LOGIN_BLOCK_SHIFT.maxPx}px))`;

export function computeLoginBlockShiftPx(vw: number, vh: number): number {
  if (vw < LOGIN_BLOCK_SHIFT.minWidthAbovePhone || vh < LOGIN_BLOCK_SHIFT.minHeightAboveShort) {
    return 0;
  }
  return Math.min(LOGIN_BLOCK_SHIFT.maxPx, (LOGIN_BLOCK_SHIFT.vhPercent / 100) * vh);
}

export interface AvoidBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const clampVal = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));

export function buildLoginAvoidBoxes(vw: number, vh: number, withError = false): AvoidBox[] {
  const iconSize = clampVal(96, 0.09 * vw, 140);
  const wordW = Math.min(vw - 48, clampVal(200, 0.22 * vw, 320));
  const wordH = wordW * WORDMARK_ASPECT_RATIO;
  const logoGap = clampVal(8, 0.012 * vw, 12);
  const logoH = iconSize + logoGap + wordH;
  const logoW = Math.max(iconSize, wordW);
  const cardW = Math.min(400, vw - 48);
  const cardH = (vw <= 480 ? LOGIN_CARD_HEIGHT.phone : LOGIN_CARD_HEIGHT.desktop)
    + (withError ? LOGIN_CARD_HEIGHT.errorExtra : 0);
  const totalH = logoH + 16 + cardH;
  const topY = (vh - totalH) / 2 - computeLoginBlockShiftPx(vw, vh);
  return [
    { left: (vw - logoW) / 2, top: topY, right: (vw + logoW) / 2, bottom: topY + logoH },
    { left: (vw - cardW) / 2, top: topY + logoH + 16, right: (vw + cardW) / 2, bottom: topY + totalH },
  ];
}

export function getVisibleSlotsForViewport(vw: number, vh: number): SlotSpec[] {
  if (vw <= 480) return vh <= 620 ? [] : PHONE_SLOTS;
  if (vw <= 900) return TABLET_SLOTS;
  if (vw <= 1180) return MID_SLOTS;
  return WIDE_SLOTS;
}

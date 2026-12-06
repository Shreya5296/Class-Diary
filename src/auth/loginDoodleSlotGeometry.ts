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

const makeBox = (slot: string, left: number, top: number, size: number): SlotBox => ({
  slot, left, top, right: left + size, bottom: top + size, size,
});

export const WIDE_SLOTS: SlotSpec[] = [
  { slot: 'slot1', size: 110, opacity: 0.75, floatDurSec: 7.4, floatDelaySec: -0.4, floatDistPx: 7,
    resolveBox: (vw, vh) => makeBox('slot1', Math.max(36, 0.05 * vw), Math.max(54, 0.08 * vh), 110) },
  { slot: 'slot2', size: 104, opacity: 0.70, floatDurSec: 8.8, floatDelaySec: -1.7, floatDistPx: 6,
    resolveBox: (vw, vh) => makeBox('slot2', vw - Math.max(36, 0.07 * vw) - 104, Math.max(64, 0.075 * vh), 104) },
  { slot: 'slot3', size: 92, opacity: 0.65, floatDurSec: 9.6, floatDelaySec: -3.1, floatDistPx: 6,
    resolveBox: (vw, vh) => makeBox('slot3', Math.max(28, 0.04 * vw), Math.max(32, 0.46 * vh), 92) },
  { slot: 'slot4', size: 86, opacity: 0.65, floatDurSec: 10.4, floatDelaySec: -3.8, floatDistPx: 8,
    resolveBox: (vw, vh) => makeBox('slot4', vw - Math.max(28, 0.04 * vw) - 86, Math.max(32, 0.63 * vh), 86) },
  { slot: 'slot5', size: 68, opacity: 0.50, floatDurSec: 6.1, floatDelaySec: -2.3, floatDistPx: 5,
    resolveBox: (vw, vh) => makeBox('slot5', Math.max(30, 0.15 * vw), Math.max(34, 0.24 * vh), 68) },
  { slot: 'slot6', size: 68, opacity: 0.55, floatDurSec: 5.5, floatDelaySec: -0.9, floatDistPx: 6.5,
    resolveBox: (vw, vh) => makeBox('slot6', vw - Math.max(32, 0.13 * vw) - 68, Math.max(38, 0.31 * vh), 68) },
  { slot: 'slot7', size: 60, opacity: 0.50, floatDurSec: 8.1, floatDelaySec: -2.9, floatDistPx: 4,
    resolveBox: (vw, vh) => makeBox('slot7', Math.max(28, 0.12 * vw), vh - Math.max(32, 0.11 * vh) - 60, 60) },
  { slot: 'slot8', size: 90, opacity: 0.70, floatDurSec: 6.7, floatDelaySec: -1.2, floatDistPx: 7.5,
    resolveBox: (vw, vh) => makeBox('slot8', vw - Math.max(32, 0.14 * vw) - 90, vh - Math.max(34, 0.05 * vh) - 90, 90) },
];

export const TABLET_SLOTS: SlotSpec[] = [
  { ...WIDE_SLOTS[0], size: 80, resolveBox: (vw, vh) => makeBox('slot1', Math.max(32, 0.05 * vw), Math.max(56, 0.055 * vh), 80) },
  { ...WIDE_SLOTS[1], size: 80, resolveBox: (vw, vh) => makeBox('slot2', vw - Math.max(32, 0.06 * vw) - 80, Math.max(56, 0.06 * vh), 80) },
  { ...WIDE_SLOTS[2], size: 80, resolveBox: (vw, vh) => makeBox('slot3', Math.max(32, 0.06 * vw), vh - Math.max(36, 0.07 * vh) - 80, 80) },
  { ...WIDE_SLOTS[3], size: 80, resolveBox: (vw, vh) => makeBox('slot4', vw - Math.max(32, 0.05 * vw) - 80, vh - Math.max(36, 0.06 * vh) - 80, 80) },
];

export const PHONE_SLOTS: SlotSpec[] = [
  { ...WIDE_SLOTS[0], size: 48, resolveBox: () => makeBox('slot1', 26, 48, 48) },
  { ...WIDE_SLOTS[1], size: 48, resolveBox: (vw) => makeBox('slot2', vw - 26 - 48, 48, 48) },
];

export function getVisibleSlotsForViewport(vw: number, vh: number): SlotSpec[] {
  if (vw <= 480) return vh <= 520 ? [] : PHONE_SLOTS;
  if (vw <= 900) return TABLET_SLOTS;
  return WIDE_SLOTS;
}

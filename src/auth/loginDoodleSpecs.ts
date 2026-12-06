export type DoodleKey = 'star' | 'cap' | 'books' | 'bulb' | 'block' | 'calendar' | 'clock' | 'pencil';

export interface DoodleSpec {
  key: DoodleKey;
  aspectRatio: number; // height / width
  minSize: number;
  maxSize: number;
  minOpacity: number;
  maxOpacity: number;
}

export interface DoodlePlacement {
  key: DoodleKey;
  leftPct: number;
  topPct: number;
  width: number;
  height: number;
  rotDeg: number;
  opacity: number;
  floatDurSec: number;
  floatDelaySec: number;
  floatDistPx: number;
}

export const DOODLE_SPECS: DoodleSpec[] = [
  { key: 'star', aspectRatio: 1, minSize: 90, maxSize: 110, minOpacity: 0.65, maxOpacity: 0.75 },
  { key: 'cap', aspectRatio: 80 / 88, minSize: 85, maxSize: 105, minOpacity: 0.64, maxOpacity: 0.74 },
  { key: 'books', aspectRatio: 80 / 84, minSize: 80, maxSize: 96, minOpacity: 0.60, maxOpacity: 0.72 },
  { key: 'pencil', aspectRatio: 1, minSize: 76, maxSize: 92, minOpacity: 0.60, maxOpacity: 0.72 },
  { key: 'calendar', aspectRatio: 1, minSize: 70, maxSize: 86, minOpacity: 0.58, maxOpacity: 0.70 },
  { key: 'bulb', aspectRatio: 84 / 72, minSize: 56, maxSize: 72, minOpacity: 0.48, maxOpacity: 0.58 },
  { key: 'block', aspectRatio: 1, minSize: 56, maxSize: 68, minOpacity: 0.55, maxOpacity: 0.66 },
  { key: 'clock', aspectRatio: 84 / 80, minSize: 48, maxSize: 60, minOpacity: 0.45, maxOpacity: 0.54 },
];

export const FALLBACK_LAYOUT: DoodlePlacement[] = [
  { key: 'star', leftPct: 5, topPct: 8, width: 110, height: 110, rotDeg: -14, opacity: 0.75, floatDurSec: 7.4, floatDelaySec: -0.4, floatDistPx: 7 },
  { key: 'cap', leftPct: 85, topPct: 8, width: 100, height: 91, rotDeg: 18, opacity: 0.7, floatDurSec: 8.8, floatDelaySec: -1.7, floatDistPx: 6 },
  { key: 'books', leftPct: 4, topPct: 46, width: 92, height: 88, rotDeg: 8, opacity: 0.65, floatDurSec: 9.6, floatDelaySec: -3.1, floatDistPx: 6 },
  { key: 'bulb', leftPct: 17, topPct: 24, width: 56, height: 65, rotDeg: -9, opacity: 0.5, floatDurSec: 6.1, floatDelaySec: -2.3, floatDistPx: 5 },
  { key: 'block', leftPct: 82, topPct: 31, width: 64, height: 64, rotDeg: 22, opacity: 0.6, floatDurSec: 5.5, floatDelaySec: -0.9, floatDistPx: 6.5 },
  { key: 'calendar', leftPct: 89, topPct: 63, width: 84, height: 84, rotDeg: 12, opacity: 0.65, floatDurSec: 10.4, floatDelaySec: -3.8, floatDistPx: 8 },
  { key: 'clock', leftPct: 12, topPct: 81, width: 52, height: 55, rotDeg: -25, opacity: 0.45, floatDurSec: 8.1, floatDelaySec: -2.9, floatDistPx: 4 },
  { key: 'pencil', leftPct: 75, topPct: 82, width: 88, height: 88, rotDeg: -24, opacity: 0.7, floatDurSec: 6.7, floatDelaySec: -1.2, floatDistPx: 7.5 },
];

export function getFallbackLayout(areaWidth: number): DoodlePlacement[] {
  if (areaWidth <= 480) {
    return [
      { key: 'star', leftPct: 7, topPct: 5, width: 48, height: 48, rotDeg: -14, opacity: 0.72, floatDurSec: 7.4, floatDelaySec: -0.4, floatDistPx: 5 },
      { key: 'cap', leftPct: 80, topPct: 7, width: 48, height: 44, rotDeg: 18, opacity: 0.68, floatDurSec: 8.8, floatDelaySec: -1.7, floatDistPx: 5 },
    ];
  }
  if (areaWidth <= 900) {
    return FALLBACK_LAYOUT.filter((d) => ['star', 'cap', 'books', 'bulb'].includes(d.key));
  }
  return FALLBACK_LAYOUT;
}

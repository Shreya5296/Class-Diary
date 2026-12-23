import type { CSSProperties } from 'react';
import type { ExternalColourKey } from './externalCalendarTypes';

export interface ExternalPaletteEntry {
  key: ExternalColourKey;
  label: string;
  bg: string;
  border: string;
  text: string;
  bgVar: string;
  borderVar: string;
  textVar: string;
}

export const DEFAULT_EXTERNAL_COLOUR_KEY: ExternalColourKey = 'purple';

export const EXTERNAL_CALENDAR_PALETTE: readonly ExternalPaletteEntry[] = [
  {
    key: 'purple',
    label: 'Purple',
    bg: '#f5f3ff',
    border: '#5b21b6',
    text: '#5b21b6',
    bgVar: 'var(--extcal-purple-bg)',
    borderVar: 'var(--extcal-purple-border)',
    textVar: 'var(--extcal-purple-text)',
  },
  {
    key: 'plum',
    label: 'Plum',
    bg: '#fae8ff',
    border: '#86198f',
    text: '#86198f',
    bgVar: 'var(--extcal-plum-bg)',
    borderVar: 'var(--extcal-plum-border)',
    textVar: 'var(--extcal-plum-text)',
  },
  {
    key: 'indigo',
    label: 'Indigo',
    bg: '#e0e7ff',
    border: '#4338ca',
    text: '#4338ca',
    bgVar: 'var(--extcal-indigo-bg)',
    borderVar: 'var(--extcal-indigo-border)',
    textVar: 'var(--extcal-indigo-text)',
  },
];

export const EXTERNAL_COLOUR_KEYS: readonly ExternalColourKey[] = EXTERNAL_CALENDAR_PALETTE.map((p) => p.key);

export function normalizeExternalColourKey(key?: string | null): ExternalColourKey {
  const norm = String(key || '').trim().toLowerCase();
  return EXTERNAL_COLOUR_KEYS.includes(norm as ExternalColourKey)
    ? (norm as ExternalColourKey)
    : DEFAULT_EXTERNAL_COLOUR_KEY;
}

export function getExternalPaletteEntry(key?: string | null): ExternalPaletteEntry {
  const norm = normalizeExternalColourKey(key);
  return EXTERNAL_CALENDAR_PALETTE.find((p) => p.key === norm) || EXTERNAL_CALENDAR_PALETTE[0];
}

export function getExternalColourVars(key?: string | null): CSSProperties {
  const entry = getExternalPaletteEntry(key);
  return {
    '--extcal-bg': entry.bgVar,
    '--extcal-border': entry.borderVar,
    '--extcal-text': entry.textVar,
  } as CSSProperties;
}

export function formatLastSyncedLabel(lastSyncedAt: string | null | undefined, nowMs = Date.now()): string {
  if (!lastSyncedAt) return 'Not synced yet';
  const parsed = Date.parse(lastSyncedAt);
  if (Number.isNaN(parsed)) return 'Not synced yet';
  const diffMin = Math.max(0, Math.floor((nowMs - parsed) / 60000));
  if (diffMin < 1) return 'Last synced just now';
  return `Last synced ${diffMin} min ago`;
}

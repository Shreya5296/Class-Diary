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
    bg: '#6d28d9',
    border: '#6d28d9',
    text: '#ffffff',
    bgVar: 'var(--extcal-purple-bg)',
    borderVar: 'var(--extcal-purple-border)',
    textVar: 'var(--extcal-purple-text)',
  },
  {
    key: 'magenta',
    label: 'Magenta',
    bg: '#be185d',
    border: '#be185d',
    text: '#ffffff',
    bgVar: 'var(--extcal-magenta-bg)',
    borderVar: 'var(--extcal-magenta-border)',
    textVar: 'var(--extcal-magenta-text)',
  },
  {
    key: 'brown',
    label: 'Brown',
    bg: '#78350f',
    border: '#78350f',
    text: '#ffffff',
    bgVar: 'var(--extcal-brown-bg)',
    borderVar: 'var(--extcal-brown-border)',
    textVar: 'var(--extcal-brown-text)',
  },
  {
    key: 'charcoal',
    label: 'Charcoal',
    bg: '#334155',
    border: '#334155',
    text: '#ffffff',
    bgVar: 'var(--extcal-charcoal-bg)',
    borderVar: 'var(--extcal-charcoal-border)',
    textVar: 'var(--extcal-charcoal-text)',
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

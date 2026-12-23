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

export const EXTERNAL_CALENDAR_PALETTE: readonly ExternalPaletteEntry[] = [
  {
    key: 'indigo',
    label: 'Indigo',
    bg: '#eef2ff',
    border: '#6366f1',
    text: '#3730a3',
    bgVar: 'var(--extcal-indigo-bg)',
    borderVar: 'var(--extcal-indigo-border)',
    textVar: 'var(--extcal-indigo-text)',
  },
  {
    key: 'teal',
    label: 'Teal',
    bg: '#f0fdfa',
    border: '#0f766e',
    text: '#115e59',
    bgVar: 'var(--extcal-teal-bg)',
    borderVar: 'var(--extcal-teal-border)',
    textVar: 'var(--extcal-teal-text)',
  },
  {
    key: 'cyan',
    label: 'Cyan',
    bg: '#ecfeff',
    border: '#0891b2',
    text: '#155e75',
    bgVar: 'var(--extcal-cyan-bg)',
    borderVar: 'var(--extcal-cyan-border)',
    textVar: 'var(--extcal-cyan-text)',
  },
  {
    key: 'violet',
    label: 'Violet',
    bg: '#f5f3ff',
    border: '#7c3aed',
    text: '#5b21b6',
    bgVar: 'var(--extcal-violet-bg)',
    borderVar: 'var(--extcal-violet-border)',
    textVar: 'var(--extcal-violet-text)',
  },
  {
    key: 'pink',
    label: 'Pink',
    bg: '#fdf2f8',
    border: '#db2777',
    text: '#9d174d',
    bgVar: 'var(--extcal-pink-bg)',
    borderVar: 'var(--extcal-pink-border)',
    textVar: 'var(--extcal-pink-text)',
  },
  {
    key: 'slate',
    label: 'Slate',
    bg: '#f1f5f9',
    border: '#64748b',
    text: '#334155',
    bgVar: 'var(--extcal-slate-bg)',
    borderVar: 'var(--extcal-slate-border)',
    textVar: 'var(--extcal-slate-text)',
  },
];

export const EXTERNAL_COLOUR_KEYS: readonly ExternalColourKey[] = EXTERNAL_CALENDAR_PALETTE.map((p) => p.key);

export function getExternalPaletteEntry(key?: string | null): ExternalPaletteEntry {
  const norm = String(key || '').trim().toLowerCase();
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

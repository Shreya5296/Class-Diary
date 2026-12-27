import { getSavedTimezone } from './userPreferences';

function parseIsoDate(isoString: string | null | undefined): Date | null {
  if (!isoString) return null;
  const clean = String(isoString).trim().replace(/T\s+(\d:)/, 'T0$1');
  const d = new Date(clean);
  return isNaN(d.getTime()) ? null : d;
}

export function formatDate(isoString: string | null | undefined, timeZone?: string): string {
  if (!isoString) return '—';
  if (typeof isoString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoString.trim())) {
    const [yStr, mStr, dStr] = isoString.trim().split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return '—';
    const checkDate = new Date(Date.UTC(y, m - 1, d));
    if (isNaN(checkDate.getTime()) || checkDate.getUTCDate() !== d || checkDate.getUTCMonth() !== m - 1) {
      return '—';
    }
    return `${dStr}/${mStr}/${yStr}`;
  }
  const date = parseIsoDate(isoString);
  if (!date) return '—';
  try {
    const tz = timeZone || getSavedTimezone();
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return formatter.format(date);
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
}

export function formatDateTime(isoString: string | null | undefined, timeZone?: string): string {
  const date = parseIsoDate(isoString);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone || getSavedTimezone(),
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatTimeOnly(isoString: string | null | undefined, timeZone?: string): string {
  const date = parseIsoDate(isoString);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timeZone || getSavedTimezone(),
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return '—';
  }
}

export function todayIstIso(refMs: number = Date.now()): string {
  return new Date(refMs + 5.5 * 3600000).toISOString().slice(0, 10);
}

export function formatIstIsoTimestamp(ms: number): string {
  return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 19) + '+05:30';
}

export function toInputDateFormat(date: Date = new Date(), timeZone?: string): string {
  try {
    const tz = timeZone || getSavedTimezone();
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  } catch {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

export function isPastDate(dateString: string): boolean {
  if (!dateString) return false;
  const target = new Date(dateString);
  const now = new Date();
  return target.getTime() < now.getTime();
}

export function formatDateDdMmYyyy(input: string | Date | null | undefined, timeZone?: string): string {
  if (!input) return '—';
  if (typeof input === 'string') {
    const clean = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      const [y, m, d] = clean.split('-');
      return `${d}/${m}/${y}`;
    }
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(clean);
    if (dmy) {
      return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
    }
  }
  const date = input instanceof Date ? input : parseIsoDate(input);
  if (!date) return '—';
  try {
    const tz = timeZone || getSavedTimezone();
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
}

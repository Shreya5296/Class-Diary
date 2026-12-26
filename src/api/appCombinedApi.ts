import { sendApiRequest } from './apiClient';
import { ApiClientError } from './apiErrors';
import type { DashboardCombinedData } from './combinedApi';
import { fetchDashboardCombined } from './combinedApi';

export interface ExternalDateRange {
  from: string;
  to: string;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Default padded external calendar range:
 * start of previous month through the end of the month 3 months ahead.
 */
export function computeDefaultExternalRange(todayIso: string): ExternalDateRange {
  const parts = String(todayIso || '').slice(0, 10).split('-');
  const year = Number(parts[0]) || new Date().getUTCFullYear();
  const month = Number(parts[1]) || (new Date().getUTCMonth() + 1);
  const fromDate = new Date(Date.UTC(year, month - 2, 1));
  const toDate = new Date(Date.UTC(year, month + 3, 0));
  return {
    from: `${fromDate.getUTCFullYear()}-${pad2(fromDate.getUTCMonth() + 1)}-01`,
    to: `${toDate.getUTCFullYear()}-${pad2(toDate.getUTCMonth() + 1)}-${pad2(toDate.getUTCDate())}`,
  };
}

function shiftIso(todayIso: string, deltaDays: number): string {
  const parts = String(todayIso || '').slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(parts[0] || 2026, (parts[1] || 1) - 1, (parts[2] || 1) + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function computeDashboardWindowRange(todayIso: string): ExternalDateRange {
  return { from: shiftIso(todayIso, -7), to: shiftIso(todayIso, 7) };
}

export function computeClassesWindowRange(todayIso: string): ExternalDateRange {
  return { from: shiftIso(todayIso, -60), to: shiftIso(todayIso, 60) };
}

export function rangeCovers(
  outer: ExternalDateRange | null | undefined,
  innerFrom: string,
  innerTo: string
): boolean {
  if (!outer || !outer.from || !outer.to) return false;
  if (!innerFrom || !innerTo) return true;
  return outer.from <= innerFrom && outer.to >= innerTo;
}

export function widenExternalRange(
  current: ExternalDateRange | null | undefined,
  reqFrom: string,
  reqTo: string
): ExternalDateRange {
  if (!current || !current.from || !current.to) {
    return { from: reqFrom, to: reqTo };
  }
  return {
    from: reqFrom && reqFrom < current.from ? reqFrom : current.from,
    to: reqTo && reqTo > current.to ? reqTo : current.to,
  };
}

export type PageScope = 'dashboard' | 'students' | 'calendar' | 'classes' | 'finances';

export async function fetchPageData(
  scope: PageScope,
  token?: string | null,
  range?: Partial<ExternalDateRange> & { all?: boolean }
): Promise<Partial<DashboardCombinedData>> {
  const payload: Record<string, unknown> = {};
  if (range?.all) {
    payload.all = true;
  } else if (range?.from && range?.to) {
    payload.from = range.from;
    payload.to = range.to;
  }
  try {
    const res = await sendApiRequest<Partial<DashboardCombinedData>>(
      `page.${scope}`,
      payload,
      { token, skipCache: true }
    );
    if (res.ok && res.data) return res.data;
  } catch (err: unknown) {
    if (err instanceof ApiClientError && (err.code === 'UNKNOWN_OPERATION' || err.message?.includes('Unknown operation'))) {
      return fetchAppCombined(token, range);
    }
    throw err;
  }
  throw new Error(`Failed to fetch ${scope} data`);
}

export async function fetchAppCombined(
  token?: string | null,
  range?: Partial<ExternalDateRange>
): Promise<DashboardCombinedData> {
  const payload: Record<string, unknown> = {};
  if (range?.from && range?.to) {
    payload.from = range.from;
    payload.to = range.to;
  }
  try {
    const res = await sendApiRequest<DashboardCombinedData>(
      'app.combined',
      payload,
      { token, skipCache: true }
    );
    if (res.ok && res.data) return res.data;
  } catch (err: unknown) {
    if (err instanceof ApiClientError && (err.code === 'UNKNOWN_OPERATION' || err.message?.includes('Unknown operation'))) {
      return fetchDashboardCombined(token);
    }
    throw err;
  }
  throw new Error('Failed to fetch app data');
}

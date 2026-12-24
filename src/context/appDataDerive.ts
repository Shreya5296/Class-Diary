import type { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import type { ExternalDateRange } from '../api/appCombinedApi';

export function deriveFinancesFromApp(data: DashboardCombinedData | null): FinancesCombinedData | null {
  if (!data) return null;
  const summary = data.summary || {
    totalInvoiced: 0,
    totalCollected: 0,
    totalOutstanding: data.overview?.outstandingFeesTotal || 0,
    currency: data.overview?.currency || 'INR',
  };
  return { summary, payments: data.payments || [], packages: data.packages || [] };
}

export function readRangeFromData(data: DashboardCombinedData | null): ExternalDateRange | null {
  const from = data?.externalCalendar?.range_from;
  const to = data?.externalCalendar?.range_to;
  return from && to ? { from, to } : null;
}

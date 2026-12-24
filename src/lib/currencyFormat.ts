import { getSavedCurrency, getCurrencySymbol } from './userPreferences';

function formatWholeAmount(
  amount: number | null | undefined,
  showSymbol = true,
  currencyOverride?: string
): string {
  const currencyCode = currencyOverride || getSavedCurrency();
  const symbol = getCurrencySymbol(currencyCode);

  if (amount === null || amount === undefined || isNaN(amount)) {
    return showSymbol ? `${symbol}0` : '0';
  }

  const rounded = Math.round(amount);
  const safeRounded = Object.is(rounded, -0) ? 0 : rounded;
  const locale = currencyCode === 'INR' ? 'en-IN' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(safeRounded);

  return showSymbol ? `${symbol}${formatted}` : formatted;
}

export function formatCurrency(
  amount: number | null | undefined,
  showSymbol = true,
  currencyOverride?: string
): string {
  return formatWholeAmount(amount, showSymbol, currencyOverride);
}

/**
 * Formats a per-class rate for display only (never alters stored values):
 * - INR rounds to whole rupees (e.g. 390.625 -> 391).
 * - Every other currency keeps its exact decimals (e.g. AUD 10.5 -> 10.5, GBP 5 -> 5).
 */
export function formatRateAmount(
  amount: number | null | undefined,
  showSymbol = true,
  currencyOverride?: string
): string {
  const currencyCode = (currencyOverride || getSavedCurrency() || 'INR').trim().toUpperCase();
  if (currencyCode === 'INR') {
    return formatWholeAmount(amount, showSymbol, currencyCode);
  }
  const symbol = getCurrencySymbol(currencyCode);

  if (amount === null || amount === undefined || isNaN(amount)) {
    return showSymbol ? `${symbol}0` : '0';
  }

  const safeVal = Object.is(amount, -0) ? 0 : amount;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 10,
  }).format(safeVal);

  return showSymbol ? `${symbol}${formatted}` : formatted;
}

export function parseCurrencyInput(input: string): number {
  if (!input) return 0;
  const clean = input.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(clean);
  return isNaN(parsed) ? 0 : Math.round(parsed * 100) / 100;
}

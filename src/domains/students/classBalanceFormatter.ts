import { CreditBookingSummary } from '../packages/creditBookingSummary';

/**
 * Formats consumed and total classes without leading zeros, e.g. '1/48', '0/12', '0/0'.
 */
export function formatClassBalance(consumed: number, total: number): string {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safeTotal = Math.max(0, Math.round(total || 0));

  return `${safeConsumed}/${safeTotal}`;
}

/**
 * Formats consumed and total classes as '27 out of 30'.
 */
export function formatClassBalanceOutOf(consumed: number, total: number): string {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safeTotal = Math.max(0, Math.round(total || 0));
  return `${safeConsumed} out of ${safeTotal}`;
}

/**
 * Returns '1 make-up class needed' / 'N make-up classes needed', or null when count <= 0.
 */
export function formatMakeupNeededLabel(count?: number | null): string | null {
  const safeCount = Math.max(0, Math.round(count || 0));
  if (safeCount <= 0) return null;
  return safeCount === 1 ? '1 make-up class needed' : `${safeCount} make-up classes needed`;
}

export function formatRemainingClasses(consumed: number, total: number): string {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safeTotal = Math.max(0, Math.round(total || 0));
  const remaining = Math.max(0, safeTotal - safeConsumed);
  return `${remaining} left`;
}

export interface FullClassBalanceDisplay {
  consumedText: string;
  remainingText: string;
  noShowNote: string | null;
}

/**
 * Shared full balance formatter used by both Upcoming and Past tabs in Class Schedule.
 */
export function formatFullClassBalance(
  consumed: number,
  purchased: number,
  bookingSummary?: CreditBookingSummary
): FullClassBalanceDisplay {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safePurchased = Math.max(0, Math.round(purchased || 0));
  const remaining = Math.max(0, safePurchased - safeConsumed);
  return {
    consumedText: `${safeConsumed} consumed`,
    remainingText: bookingSummary ? bookingSummary.headline : `${remaining} remaining`,
    noShowNote: bookingSummary?.noShowNote || null,
  };
}

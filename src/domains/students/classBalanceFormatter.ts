/**
 * Formats consumed and total classes without leading zeros, e.g. '1/48', '0/12', '0/0'.
 */
export function formatClassBalance(consumed: number, total: number): string {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safeTotal = Math.max(0, Math.round(total || 0));

  return `${safeConsumed}/${safeTotal}`;
}

export function formatRemainingClasses(consumed: number, total: number): string {
  const safeConsumed = Math.max(0, Math.round(consumed || 0));
  const safeTotal = Math.max(0, Math.round(total || 0));
  const remaining = Math.max(0, safeTotal - safeConsumed);
  return `${remaining} left`;
}

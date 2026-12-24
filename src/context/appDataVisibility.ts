export const APP_DATA_VISIBILITY_STALE_MS = 5 * 60 * 1000; // 5 minutes

/**
 * True when the user appears to be actively typing in a form field or
 * interacting with an open modal dialog, so background refresh should wait.
 */
export function hasActiveUserInteraction(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (active) {
    const tag = String(active.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (active.isContentEditable) return true;
  }
  if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return true;
  return false;
}

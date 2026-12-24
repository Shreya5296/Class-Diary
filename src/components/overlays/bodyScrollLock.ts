let lockCount = 0;
let prevOverflow = '';

/**
 * Ref-counted body scroll lock so stacked/nested dialogs keep background
 * page content locked until the last open dialog closes.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined' || !document.body) return () => {};
  if (lockCount === 0) {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.style.overflow = prevOverflow;
    }
  };
}

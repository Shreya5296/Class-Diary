import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import {
  ACTION_ERROR_AUTO_DISMISS_MS,
  clearActionErrors,
  dismissActionError,
  reportActionError,
  subscribeActionErrors,
  ActionErrorItem,
} from '../../src/context/actionErrorToast';

describe('Item 6: ActionErrorToast deduplicates and auto-dismisses', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearActionErrors();
  });

  afterEach(() => {
    clearActionErrors();
    vi.useRealTimers();
  });

  it('deduplicates identical title+message errors into a single toast', () => {
    let latest: ActionErrorItem[] = [];
    const unsub = subscribeActionErrors((items) => { latest = items; });
    const id1 = reportActionError('Class not saved', 'Time conflict');
    const id2 = reportActionError('Class not saved', 'Time conflict');
    expect(id2).toBe(id1);
    expect(latest).toHaveLength(1);
    unsub();
  });

  it('auto-dismisses after timeout and clears immediately on dismiss/clear', () => {
    let latest: ActionErrorItem[] = [];
    const unsub = subscribeActionErrors((items) => { latest = items; });
    reportActionError('Class not saved', 'Server error');
    expect(latest).toHaveLength(1);
    vi.advanceTimersByTime(ACTION_ERROR_AUTO_DISMISS_MS - 1);
    expect(latest).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(latest).toHaveLength(0);

    const id = reportActionError('Payment not saved', 'Network error');
    expect(latest).toHaveLength(1);
    dismissActionError(id);
    expect(latest).toHaveLength(0);

    reportActionError('A', '1');
    reportActionError('B', '2');
    expect(latest).toHaveLength(2);
    clearActionErrors();
    expect(latest).toHaveLength(0);
    unsub();
  });
});

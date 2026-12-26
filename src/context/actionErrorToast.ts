export interface ActionErrorItem {
  id: string;
  title: string;
  message: string;
}

type Listener = (items: ActionErrorItem[]) => void;

export const ACTION_ERROR_AUTO_DISMISS_MS = 6000;

let items: ActionErrorItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function clearTimer(id: string): void {
  const t = timers.get(id);
  if (t !== undefined) {
    clearTimeout(t);
    timers.delete(id);
  }
}

function scheduleAutoDismiss(id: string): void {
  clearTimer(id);
  if (typeof setTimeout !== 'function') return;
  const t = setTimeout(() => {
    timers.delete(id);
    dismissActionError(id);
  }, ACTION_ERROR_AUTO_DISMISS_MS);
  timers.set(id, t);
}

function emit(): void {
  const copy = items.slice();
  listeners.forEach((l) => l(copy));
}

export function subscribeActionErrors(listener: Listener): () => void {
  listeners.add(listener);
  listener(items.slice());
  return () => { listeners.delete(listener); };
}

export function reportActionError(title: string, message: string): string {
  const cleanTitle = String(title || '').trim();
  const cleanMessage = String(message || '').trim();
  const existing = items.find((it) => it.title === cleanTitle && it.message === cleanMessage);
  if (existing) {
    scheduleAutoDismiss(existing.id);
    return existing.id;
  }
  const id = `acterr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const dropped = items.length >= 3 ? items.slice(0, items.length - 2) : [];
  dropped.forEach((it) => clearTimer(it.id));
  items = [...items.slice(-2), { id, title: cleanTitle, message: cleanMessage }];
  scheduleAutoDismiss(id);
  emit();
  return id;
}

export function dismissActionError(id: string): void {
  clearTimer(id);
  const next = items.filter((it) => it.id !== id);
  if (next.length === items.length) return;
  items = next;
  emit();
}

export function clearActionErrors(): void {
  if (items.length === 0 && timers.size === 0) return;
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  items = [];
  emit();
}

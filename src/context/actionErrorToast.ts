export interface ActionErrorItem {
  id: string;
  title: string;
  message: string;
}

type Listener = (items: ActionErrorItem[]) => void;

let items: ActionErrorItem[] = [];
const listeners = new Set<Listener>();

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
  const id = `acterr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  items = [...items.slice(-2), { id, title, message }];
  emit();
  return id;
}

export function dismissActionError(id: string): void {
  items = items.filter((it) => it.id !== id);
  emit();
}

export function clearActionErrors(): void {
  items = [];
  emit();
}

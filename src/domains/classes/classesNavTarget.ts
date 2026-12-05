export interface ClassesNavigationTarget {
  studentId?: string;
  tab?: 'upcoming' | 'past';
}

const STORAGE_KEY = 'classes_nav_target_v1';
let memoryTarget: ClassesNavigationTarget | null = null;

export function setClassesNavigationTarget(target: ClassesNavigationTarget): void {
  memoryTarget = target;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumeClassesNavigationTarget(): ClassesNavigationTarget | null {
  let target = memoryTarget;
  memoryTarget = null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        sessionStorage.removeItem(STORAGE_KEY);
        if (!target) target = JSON.parse(raw) as ClassesNavigationTarget;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return target;
}

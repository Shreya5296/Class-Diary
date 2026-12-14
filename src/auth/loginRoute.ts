import type { NavSection } from '../layout/Sidebar';

const VALID_SECTIONS: readonly NavSection[] = [
  'dashboard',
  'calendar',
  'students',
  'library',
  'finances',
  'classes',
  'settings',
];

let rememberedSection: NavSection | null = null;

function stripHash(hash: string): string {
  return hash.replace(/^#/, '').trim().toLowerCase();
}

export function isValidSection(value: string | null | undefined): value is NavSection {
  if (!value) return false;
  return (VALID_SECTIONS as readonly string[]).includes(stripHash(value));
}

export function isUnknownHash(hash: string | null | undefined): boolean {
  if (!hash) return false;
  const clean = stripHash(hash);
  if (!clean || clean === 'login') return false;
  return !isValidSection(clean) && clean !== 'fees' && clean !== 'reports';
}

export function isLoginHash(hash: string): boolean {
  return stripHash(hash) === 'login';
}

export function replaceHash(hashValue: string): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const target = hashValue.startsWith('#') ? hashValue : `#${hashValue}`;
  if (window.location.hash !== target) {
    const nextUrl = `${window.location.pathname}${window.location.search}${target}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }
}

export function rememberDeepLink(hash: string): NavSection | null {
  const clean = stripHash(hash);
  if (clean === 'login' || !isValidSection(clean)) {
    return rememberedSection;
  }
  rememberedSection = clean as NavSection;
  return rememberedSection;
}

export function clearRememberedSection(): void {
  rememberedSection = null;
}

export function getRememberedSection(): NavSection | null {
  return rememberedSection;
}

export function takeRememberedSection(): NavSection | null {
  const next = rememberedSection;
  rememberedSection = null;
  return next;
}

export function setLoginHash(): void {
  replaceHash('#login');
}

export function parseSectionFromHash(hash: string): NavSection {
  const clean = stripHash(hash);
  return isValidSection(clean) ? (clean as NavSection) : 'dashboard';
}

export function resolvePostLoginSection(currentHash?: string): NavSection {
  const remembered = takeRememberedSection();
  if (remembered) return remembered;
  if (currentHash && isValidSection(currentHash)) {
    return stripHash(currentHash) as NavSection;
  }
  return 'dashboard';
}

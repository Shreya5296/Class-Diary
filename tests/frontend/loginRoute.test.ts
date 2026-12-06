import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  clearRememberedSection,
  getRememberedSection,
  isLoginHash,
  isValidSection,
  parseSectionFromHash,
  rememberDeepLink,
  resolvePostLoginSection,
  setLoginHash,
  takeRememberedSection,
} from '../../src/auth/loginRoute';
import { handleSignOut } from '../../src/auth/signOut';

function installMockWindow(initialHash: string) {
  let hash = initialHash;
  let historyLength = 1;
  let hashchangeCount = 0;
  const replaceCalls: string[] = [];

  const mockWindow = {
    location: {
      pathname: '/',
      search: '',
      get hash() {
        return hash;
      },
      set hash(val: string) {
        hash = val.startsWith('#') ? val : `#${val}`;
        historyLength += 1;
        hashchangeCount += 1;
      },
    },
    history: {
      state: null as unknown,
      get length() {
        return historyLength;
      },
      replaceState(_state: unknown, _title: string, url: string) {
        const idx = url.indexOf('#');
        hash = idx >= 0 ? url.slice(idx) : '';
        replaceCalls.push(hash);
      },
    },
  };

  vi.stubGlobal('window', mockWindow);
  return {
    getHash: () => hash,
    getHistoryLength: () => historyLength,
    getHashchangeCount: () => hashchangeCount,
    getReplaceCalls: () => replaceCalls,
  };
}

describe('v93 Follow-up 10 Part A: Login route (#login) & deep-link helpers', () => {
  beforeEach(() => {
    clearRememberedSection();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearRememberedSection();
  });

  it('validates allowed sections and never treats login as a valid destination section', () => {
    for (const s of ['dashboard', 'calendar', 'students', 'finances', 'classes', 'settings']) {
      expect(isValidSection(s)).toBe(true);
      expect(isValidSection(`#${s}`)).toBe(true);
    }
    expect(isValidSection('login')).toBe(false);
    expect(isValidSection('#login')).toBe(false);
    expect(isValidSection('unknown')).toBe(false);
    expect(isValidSection('')).toBe(false);
    expect(isLoginHash('#login')).toBe(true);
    expect(isLoginHash('#settings')).toBe(false);
  });

  it('signed out with #settings replaces hash to #login without growing history, remembers settings, and lands there after sign-in', () => {
    const win = installMockWindow('#settings');
    rememberDeepLink(win.getHash());
    setLoginHash();

    expect(win.getHash()).toBe('#login');
    expect(getRememberedSection()).toBe('settings');
    expect(win.getHistoryLength()).toBe(1);
    expect(win.getHashchangeCount()).toBe(0);
    expect(win.getReplaceCalls()).toEqual(['#login']);

    expect(resolvePostLoginSection(win.getHash())).toBe('settings');
    expect(takeRememberedSection()).toBeNull();
    expect(resolvePostLoginSection(win.getHash())).toBe('dashboard');
  });

  it('signed out with empty hash sets #login and resolves to dashboard after sign-in', () => {
    const win = installMockWindow('');
    rememberDeepLink(win.getHash());
    setLoginHash();

    expect(win.getHash()).toBe('#login');
    expect(getRememberedSection()).toBeNull();
    expect(win.getHistoryLength()).toBe(1);
    expect(resolvePostLoginSection(win.getHash())).toBe('dashboard');
  });

  it('ignores invalid remembered deep links and falls back #login while signed in to #dashboard', () => {
    rememberDeepLink('#nonexistent');
    expect(getRememberedSection()).toBeNull();
    rememberDeepLink('#login');
    expect(getRememberedSection()).toBeNull();
    expect(parseSectionFromHash('#login')).toBe('dashboard');
    expect(parseSectionFromHash('#bogus')).toBe('dashboard');
    expect(resolvePostLoginSection('#login')).toBe('dashboard');
  });

  it('signOut sets #login via replaceState and clears any remembered section', () => {
    const win = installMockWindow('#students');
    rememberDeepLink('#students');
    expect(getRememberedSection()).toBe('students');

    handleSignOut();

    expect(win.getHash()).toBe('#login');
    expect(getRememberedSection()).toBeNull();
    expect(win.getHistoryLength()).toBe(1);
    expect(win.getHashchangeCount()).toBe(0);
    expect(resolvePostLoginSection(win.getHash())).toBe('dashboard');
  });

  it('wires App.tsx, RequireAdmin.tsx, signOut.ts, and mock auth mode through loginRoute without infinite loops', () => {
    const root = process.cwd();
    const appTsx = fs.readFileSync(path.join(root, 'src/app/App.tsx'), 'utf8');
    const reqTsx = fs.readFileSync(path.join(root, 'src/auth/RequireAdmin.tsx'), 'utf8');
    const outTs = fs.readFileSync(path.join(root, 'src/auth/signOut.ts'), 'utf8');

    expect(appTsx).toContain('resolvePostLoginSection');
    expect(appTsx).toContain('replaceHash');
    expect(appTsx).toContain('isLoginHash');
    expect(reqTsx).toContain('rememberDeepLink');
    expect(reqTsx).toContain('setLoginHash');
    expect(reqTsx).toContain('enableMockAuth');
    expect(outTs).toContain('clearRememberedSection');
    expect(outTs).toContain('setLoginHash');
  });
});

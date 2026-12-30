import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { StudentFinancialRecord } from '../../src/domains/finances/financeTypes';
import { AuthContext, AuthProvider, INVALID_STORED_KEY_MESSAGE, SESSION_EXPIRED_MESSAGE } from '../../src/auth/AuthProvider';
import { RequireAdmin } from '../../src/auth/RequireAdmin';
import { clearStoredToken, getStoredToken, storeToken, TOKEN_KEY, USER_KEY } from '../../src/auth/identityToken';
import { handleSignOut } from '../../src/auth/signOut';
import { onAuthFailure, shouldTriggerAuthFailure } from '../../src/api/authFailure';
import { sendApiRequest } from '../../src/api/apiClient';
import * as runtimeConfig from '../../src/config/runtimeConfig';
import styles from '../../src/domains/finances/financesPage.module.css';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(k: string) { return store.has(k) ? store.get(k)! : null; },
    key(i: number) { return Array.from(store.keys())[i] ?? null; },
    removeItem(k: string) { store.delete(k); },
    setItem(k: string, v: string) { store.set(k, String(v)); },
  };
}

describe('Student Balances Table formatting', () => {
  it('renders NIL in green with no Settled word and no checkmark for zero balance', () => {
    const records: StudentFinancialRecord[] = [
      {
        student_id: 'STU_ZERO',
        student_name: 'Zero Balance',
        packageTotalsByCurrency: { INR: 5000 },
        paymentTotalsByCurrency: { INR: 5000 },
        paymentCount: 1,
      },
    ];

    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    const text = html.replace(/<[^>]+>/g, ' ');
    expect(html).toContain(`<span class="${styles.cellSettled}">NIL</span>`);
    expect(text).not.toContain('Settled');
    expect(text).not.toContain('✓');
  });

  it('renders positive balance in amber by default and red when due date has passed, preserving non-INR symbol', () => {
    const records: StudentFinancialRecord[] = [
      {
        student_id: 'STU_EUR',
        student_name: 'Euro Student',
        packageTotalsByCurrency: { EUR: 300 },
        paymentTotalsByCurrency: { EUR: 129 },
        paymentCount: 4,
      },
    ];

    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    const text = html.replace(/<[^>]+>/g, ' ');
    expect(html).toContain(`<span class="${styles.cellWarning}">EUR 171</span>`);
    expect(text).not.toContain('due');
    expect(text).not.toContain('Settled');

    const overdueHtml = renderToStaticMarkup(
      <StudentBalanceTable records={[{ ...records[0], hasOverdueDueDate: true }]} />
    );
    expect(overdueHtml).toContain(`<span class="${styles.cellDanger}">EUR 171</span>`);
  });

  it('strips " / class" suffix from both per-class rate lines', () => {
    const records: StudentFinancialRecord[] = [
      {
        student_id: 'STU_AUD',
        student_name: 'Aussie Student',
        packageTotalsByCurrency: { AUD: 100 },
        paymentTotalsByCurrency: { AUD: 100 },
        paymentCount: 2,
        perClassRate: {
          hasRate: true,
          inrDisplay: '₹350 / class',
          localDisplay: 'A$10 / class',
          localCurrency: 'AUD',
        },
      },
    ];

    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(html).toContain('INR 350');
    expect(html).toContain('AUD 10');
    expect(html).not.toContain(' / class');
    expect(html).not.toContain('/ class');
  });

  it('renders singular "1 payment" and plural "4 payments"', () => {
    const records: StudentFinancialRecord[] = [
      {
        student_id: 'STU_ONE',
        student_name: 'One Payment',
        packageTotalsByCurrency: { INR: 1000 },
        paymentTotalsByCurrency: { INR: 1000 },
        paymentCount: 1,
      },
      {
        student_id: 'STU_FOUR',
        student_name: 'Four Payments',
        packageTotalsByCurrency: { INR: 4000 },
        paymentTotalsByCurrency: { INR: 4000 },
        paymentCount: 4,
      },
    ];

    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(html).toContain('1 payment');
    expect(html).toContain('4 payments');
    expect(html).not.toContain('payment(s)');
  });

  it('uses Package Value and Payments Received headers without Lifetime prefix', () => {
    const records: StudentFinancialRecord[] = [
      {
        student_id: 'STU_HDR',
        student_name: 'Header Check',
        packageTotalsByCurrency: { INR: 1000 },
        paymentTotalsByCurrency: { INR: 1000 },
        paymentCount: 1,
      },
    ];

    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(html).toContain('Package Value');
    expect(html).toContain('Payments Received');
    expect(html).not.toContain('Lifetime');
  });
});

describe('Administrator login persistence', () => {
  let localMock: Storage;
  let sessionMock: Storage;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    localMock = makeMemoryStorage();
    sessionMock = makeMemoryStorage();
    vi.stubGlobal('localStorage', localMock);
    vi.stubGlobal('sessionStorage', sessionMock);
    originalFetch = globalThis.fetch;
    clearStoredToken();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('stores token in localStorage and skips the login screen when present', () => {
    storeToken('persisted_tok_abc');
    expect(localMock.getItem(TOKEN_KEY)).toBe('persisted_tok_abc');
    expect(sessionMock.getItem(TOKEN_KEY)).toBeNull();

    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin>
          <div data-testid="dash">Dashboard Ready</div>
        </RequireAdmin>
      </AuthProvider>
    );
    expect(html).toContain('Dashboard Ready');
    expect(html).not.toContain('Sign In as Administrator');
  });

  it('shows the login screen when no stored key exists', () => {
    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin>
          <div>Dashboard Ready</div>
        </RequireAdmin>
      </AuthProvider>
    );
    expect(html).toContain('Sign In as Administrator');
    expect(html).not.toContain('Dashboard Ready');
  });

  it('migrates an existing sessionStorage token and user snapshot into localStorage', () => {
    sessionMock.setItem(TOKEN_KEY, 'legacy_session_tok');
    sessionMock.setItem(USER_KEY, JSON.stringify({ email: 'admin@example.com', name: 'Admin', isAdmin: true }));

    expect(getStoredToken()).toBe('legacy_session_tok');
    expect(localMock.getItem(TOKEN_KEY)).toBe('legacy_session_tok');
    expect(sessionMock.getItem(TOKEN_KEY)).toBeNull();
    expect(localMock.getItem(USER_KEY)).toContain('admin@example.com');
    expect(sessionMock.getItem(USER_KEY)).toBeNull();
  });

  it('clears stored token from localStorage and sessionStorage on sign-out', () => {
    localMock.setItem(TOKEN_KEY, 'active_tok');
    localMock.setItem(USER_KEY, JSON.stringify({ email: 'admin@example.com', name: 'Admin', isAdmin: true }));
    sessionMock.setItem(TOKEN_KEY, 'stale_session_tok');

    handleSignOut();
    expect(localMock.getItem(TOKEN_KEY)).toBeNull();
    expect(localMock.getItem(USER_KEY)).toBeNull();
    expect(sessionMock.getItem(TOKEN_KEY)).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('triggers auth failure handler on UNAUTHORIZED backend call, clears stored key, and skips login ops', async () => {
    expect(shouldTriggerAuthFailure('auth.login', 'UNAUTHORIZED', 'Invalid administrator access key')).toBe(false);
    expect(shouldTriggerAuthFailure('auth.loginWithDashboard', 'UNAUTHORIZED', 'Invalid administrator access key')).toBe(false);
    expect(shouldTriggerAuthFailure('dashboard.combined', 'UNAUTHORIZED', 'Session token has expired')).toBe(true);
    expect(shouldTriggerAuthFailure('dashboard.combined', 'CONFIGURATION_ERROR', 'ADMIN_AUTH_KEY is not configured')).toBe(false);

    storeToken('bad_stored_tok');
    const seenMessages: string[] = [];
    const unsubscribe = onAuthFailure((msg) => {
      handleSignOut();
      seenMessages.push(msg || INVALID_STORED_KEY_MESSAGE);
    });

    vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
      appsScriptUrl: 'https://example.test/exec',
      useMockData: false,
      enableMockAuth: false,
    } as any);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Session token has expired' } }),
    }));

    try {
      await expect(sendApiRequest('dashboard.combined', {}, { token: 'bad_stored_tok' })).rejects.toThrow('Session token has expired');
      expect(seenMessages).toContain('Session token has expired');
      expect(localMock.getItem(TOKEN_KEY)).toBeNull();
      expect(getStoredToken()).toBeNull();

      const loginHtml = renderToStaticMarkup(
        <AuthContext.Provider value={{
          status: 'unauthenticated',
          user: null,
          token: null,
          errorMessage: INVALID_STORED_KEY_MESSAGE,
          signInWithToken: vi.fn(),
          signOut: vi.fn(),
          setError: vi.fn(),
          updateDisplayName: vi.fn(),
        }}>
          <RequireAdmin>
            <div>Dashboard Ready</div>
          </RequireAdmin>
        </AuthContext.Provider>
      );
      expect(loginHtml).toContain('Sign In as Administrator');
      expect(loginHtml).toContain(INVALID_STORED_KEY_MESSAGE);
      expect(loginHtml).not.toContain('Dashboard Ready');
    } finally {
      unsubscribe();
    }
  });

  it('clears a stored token whose exp is in the past and shows the neutral session-expired message', () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 60;
    const payloadB64 = Buffer.from(JSON.stringify({ email: 'admin@example.com', exp: expiredExp })).toString('base64');
    storeToken(`${payloadB64}.sig`);

    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin>
          <div>Dashboard Ready</div>
        </RequireAdmin>
      </AuthProvider>
    );

    expect(localMock.getItem(TOKEN_KEY)).toBeNull();
    expect(getStoredToken()).toBeNull();
    expect(html).toContain(SESSION_EXPIRED_MESSAGE);
    expect(html).not.toContain(INVALID_STORED_KEY_MESSAGE);
    expect(html).not.toContain('Dashboard Ready');
  });

  it('loads the app with no login prompt when stored token exp is in the future', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const payloadB64 = Buffer.from(JSON.stringify({ email: 'admin@example.com', exp: futureExp })).toString('base64');
    storeToken(`${payloadB64}.sig`);

    const html = renderToStaticMarkup(
      <AuthProvider>
        <RequireAdmin>
          <div>Dashboard Ready</div>
        </RequireAdmin>
      </AuthProvider>
    );

    expect(html).toContain('Dashboard Ready');
    expect(html).not.toContain('Sign In as Administrator');
    expect(html).not.toContain(SESSION_EXPIRED_MESSAGE);
  });
});

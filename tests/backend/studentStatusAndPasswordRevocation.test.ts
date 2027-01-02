import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
// @ts-ignore
import ApiEntry from '../../02-backend/apps-script/api/ApiEntry.gs';
// @ts-ignore
import { SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';

function postOp(operation: string, payload: Record<string, unknown>, token?: string) {
  const res = ApiEntry.doPost({
    postData: {
      contents: JSON.stringify({
        apiVersion: '1',
        operation,
        identityToken: token,
        token,
        payload,
        data: payload,
      }),
    },
  });
  return res.payload;
}

function assertNoPasswordLeakInResponse(label: string, res: unknown) {
  const serialized = JSON.stringify(res);
  expect(serialized, `${label} leaked password_hash`).not.toContain('password_hash');
  expect(serialized, `${label} leaked password_salt`).not.toContain('password_salt');
  expect(serialized, `${label} leaked password_version`).not.toContain('password_version');
}

describe('Student status gate & password-change session revocation', () => {
  let spreadsheet: MockSpreadsheet;
  let adminToken: string;

  beforeEach(() => {
    const mockCacheStore: Record<string, string> = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        put: (key: string, val: string) => { mockCacheStore[key] = val; },
        remove: (key: string) => { delete mockCacheStore[key]; },
      }),
    };

    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    SpreadsheetProvider.setMockSpreadsheet(spreadsheet);
    (globalThis as any).getSpreadsheet = () => spreadsheet;

    const stuSheet = spreadsheet.getSheetByName('Students')!;
    stuSheet.appendRow(['STU_ACTIVE', 'Active Student', 'Parent 1', '9990001111', 'p1@example.com', '', 's1@example.com', 'Piano', 'ACTIVE', '']);
    stuSheet.appendRow(['STU_INACTIVE', 'Inactive Student', 'Parent 2', '9990002222', 'p2@example.com', '', 's2@example.com', 'Piano', 'INACTIVE', '']);
    stuSheet.appendRow(['STU_HOLD', 'Hold Student', 'Parent 3', '9990003333', 'p3@example.com', '', 's3@example.com', 'Piano', 'HOLD', '']);
    stuSheet.appendRow(['STU_ARCHIVED', 'Archived Student', 'Parent 4', '9990004444', 'p4@example.com', '', 's4@example.com', 'Piano', 'ARCHIVED', '']);

    const adminLogin = postOp('auth.login', { key: 'test_admin_secret_key_123' });
    adminToken = adminLogin.data.token;

    for (const id of ['STU_ACTIVE', 'STU_INACTIVE', 'STU_HOLD', 'STU_ARCHIVED']) {
      const res = postOp('students.setPassword', { studentId: id, password: 'valid-pass-1' }, adminToken);
      expect(res.ok).toBe(true);
    }
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
  });

  it('refuses INACTIVE, HOLD, and ARCHIVED students while allowing ACTIVE students', () => {
    const activeRes = postOp('auth.studentLogin', { studentId: 'STU_ACTIVE', password: 'valid-pass-1' });
    expect(activeRes.ok).toBe(true);
    expect(activeRes.data.token).toBeTruthy();
    assertNoPasswordLeakInResponse('active student login', activeRes);

    for (const blockedId of ['STU_INACTIVE', 'STU_HOLD', 'STU_ARCHIVED']) {
      const blockedRes = postOp('auth.studentLogin', { studentId: blockedId, password: 'valid-pass-1' });
      expect(blockedRes.ok, `${blockedId} should be refused`).toBe(false);
      expect(blockedRes.error.message).toBe('Your access is not active. Please contact your teacher.');
      assertNoPasswordLeakInResponse(`blocked login ${blockedId}`, blockedRes);
    }

    // Wrong password on inactive student still returns generic credential error
    const wrongPw = postOp('auth.studentLogin', { studentId: 'STU_INACTIVE', password: 'wrong-password' });
    expect(wrongPw.ok).toBe(false);
    expect(wrongPw.error.code).toBe('UNAUTHORIZED');
    expect(wrongPw.error.message).toBe('Invalid Student ID or password');
  });

  it('revokes old student tokens when teacher resets password', () => {
    const login = postOp('auth.studentLogin', { studentId: 'STU_ACTIVE', password: 'valid-pass-1' });
    expect(login.ok).toBe(true);
    const oldToken = login.data.token;

    expect(postOp('student.portal.get', {}, oldToken).ok).toBe(true);

    const reset = postOp('students.setPassword', { studentId: 'STU_ACTIVE', password: 'teacher-reset-2' }, adminToken);
    expect(reset.ok).toBe(true);
    assertNoPasswordLeakInResponse('teacher reset password', reset);

    const afterReset = postOp('student.portal.get', {}, oldToken);
    expect(afterReset.ok).toBe(false);
    expect(afterReset.error.code).toBe('UNAUTHORIZED');
    assertNoPasswordLeakInResponse('refused old token', afterReset);
  });

  it('allows student to change own password, revokes other sessions, keeps current session valid, and blocks cross-student change', () => {
    const sessionA = postOp('auth.studentLogin', { studentId: 'STU_ACTIVE', password: 'valid-pass-1' });
    const sessionB = postOp('auth.studentLogin', { studentId: 'STU_ACTIVE', password: 'valid-pass-1' });
    expect(sessionA.ok).toBe(true);
    expect(sessionB.ok).toBe(true);
    const tokenA = sessionA.data.token;
    const tokenB = sessionB.data.token;

    // Cross-student attempt must be refused
    const crossChange = postOp('student.portal.changePassword', {
      studentId: 'STU_INACTIVE',
      currentPassword: 'valid-pass-1',
      newPassword: 'new-pass-2',
    }, tokenA);
    expect(crossChange.ok).toBe(false);
    expect(crossChange.error.code).toBe('FORBIDDEN');
    assertNoPasswordLeakInResponse('cross-student password change', crossChange);

    // Wrong current password is refused without leaking password fields
    const badCurrent = postOp('student.portal.changePassword', {
      currentPassword: 'wrong-password',
      newPassword: 'new-pass-2',
    }, tokenA);
    expect(badCurrent.ok).toBe(false);
    expect(badCurrent.error.code).toBe('VALIDATION_ERROR');
    assertNoPasswordLeakInResponse('wrong current password', badCurrent);

    // Valid password change on sessionA
    const changed = postOp('student.portal.changePassword', {
      currentPassword: 'valid-pass-1',
      newPassword: 'new-pass-2',
    }, tokenA);
    expect(changed.ok).toBe(true);
    expect(changed.data.token).toBeTruthy();
    expect(JSON.stringify(changed)).not.toContain('new-pass-2');
    assertNoPasswordLeakInResponse('student changePassword success', changed);

    // Other session (tokenB) and pre-change tokenA are now refused
    const otherSessionRes = postOp('student.portal.get', {}, tokenB);
    expect(otherSessionRes.ok).toBe(false);
    expect(otherSessionRes.error.code).toBe('UNAUTHORIZED');

    // New token from changePassword keeps current session signed in
    const newSessionRes = postOp('student.portal.get', {}, changed.data.token);
    expect(newSessionRes.ok).toBe(true);
    assertNoPasswordLeakInResponse('portal get with new token', newSessionRes);

    // Student token is still refused on teacher operations
    const adminAttempt = postOp('students.setPassword', { studentId: 'STU_ACTIVE', password: 'hacked' }, changed.data.token);
    expect(adminAttempt.ok).toBe(false);
    expect(adminAttempt.error.code).toBe('FORBIDDEN');
  });
});

describe('Password version backfill, tolerant check, changePassword lockout, and blank status', () => {
  let mockCacheStore: Record<string, string>;

  beforeEach(() => {
    mockCacheStore = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        put: (key: string, val: string) => { mockCacheStore[key] = val; },
        remove: (key: string) => { delete mockCacheStore[key]; },
      }),
    };
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
  });

  function setupLegacySheetWithPrehashedPassword(opts: { includeVersionCol: boolean; versionValue?: string; status?: string }) {
    // Generate a valid hash+salt using a throwaway sheet, then build a clean sheet without password_version
    const tmp = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(tmp, SheetRegistry, '1.0.0');
    tmp.getSheetByName('Students')!.appendRow(['STU_LEG', 'Legacy Student', 'Parent L', '9990009999', 'pl@example.com', '', 'sl@example.com', 'Piano', 'ACTIVE', '']);
    SpreadsheetProvider.setMockSpreadsheet(tmp);
    (globalThis as any).getSpreadsheet = () => tmp;
    const adm = postOp('auth.login', { key: 'test_admin_secret_key_123' });
    postOp('students.setPassword', { studentId: 'STU_LEG', password: 'legacy-pass-1' }, adm.data.token);
    const tmpRows = tmp.getSheetByName('Students')!.getData();
    const legacyHash = tmpRows[1][10];
    const legacySalt = tmpRows[1][11];

    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const stuSheet = ss.getSheetByName('Students')!;
    const headers = stuSheet.getHeaders().slice();
    headers.push('password_hash', 'password_salt');
    if (opts.includeVersionCol) headers.push('password_version');
    stuSheet.rows[0] = headers;
    const row: any[] = ['STU_LEG', 'Legacy Student', 'Parent L', '9990009999', 'pl@example.com', '', 'sl@example.com', 'Piano', opts.status !== undefined ? opts.status : 'ACTIVE', '', legacyHash, legacySalt];
    if (opts.includeVersionCol) row.push(opts.versionValue ?? '');
    stuSheet.rows.push(row);

    SpreadsheetProvider.setMockSpreadsheet(ss);
    (globalThis as any).getSpreadsheet = () => ss;
    return ss;
  }

  it('backfills missing password_version column and allows legacy student sign-in + portal get', () => {
    const ss = setupLegacySheetWithPrehashedPassword({ includeVersionCol: false });
    const stuSheet = ss.getSheetByName('Students')!;
    expect(stuSheet.getHeaders()).not.toContain('password_version');

    const login = postOp('auth.studentLogin', { studentId: 'STU_LEG', password: 'legacy-pass-1' });
    expect(login.ok).toBe(true);
    expect(login.data.token).toBeTruthy();
    assertNoPasswordLeakInResponse('legacy login without col', login);

    const portal = postOp('student.portal.get', {}, login.data.token);
    expect(portal.ok).toBe(true);
    expect(portal.data.student.student_id).toBe('STU_LEG');
    assertNoPasswordLeakInResponse('legacy portal without col', portal);

    expect(stuSheet.getHeaders().slice(-1)[0]).toBe('password_version');
    const verIdx = stuSheet.getHeaders().indexOf('password_version');
    expect(stuSheet.getData()[1][verIdx]).toBeTruthy();
  });

  it('backfills empty password_version cell on a row with non-empty password_hash', () => {
    const ss = setupLegacySheetWithPrehashedPassword({ includeVersionCol: true, versionValue: '' });
    const stuSheet = ss.getSheetByName('Students')!;
    const verIdx = stuSheet.getHeaders().indexOf('password_version');
    expect(stuSheet.getData()[1][verIdx]).toBe('');

    const login = postOp('auth.studentLogin', { studentId: 'STU_LEG', password: 'legacy-pass-1' });
    expect(login.ok).toBe(true);
    const portal = postOp('student.portal.get', {}, login.data.token);
    expect(portal.ok).toBe(true);
    expect(stuSheet.getData()[1][verIdx]).toBeTruthy();
  });

  it('still refuses a token whose version differs from a non-empty stored version', () => {
    const ss = setupLegacySheetWithPrehashedPassword({ includeVersionCol: true, versionValue: 'v_initial' });
    const login = postOp('auth.studentLogin', { studentId: 'STU_LEG', password: 'legacy-pass-1' });
    expect(login.ok).toBe(true);
    const oldToken = login.data.token;

    // Simulate version rotation in sheet
    const stuSheet = ss.getSheetByName('Students')!;
    const verIdx = stuSheet.getHeaders().indexOf('password_version');
    stuSheet.rows[1][verIdx] = 'v_rotated';
    SheetCache_clear(stuSheet);
    SheetCache_clear('Students');

    const portal = postOp('student.portal.get', {}, oldToken);
    expect(portal.ok).toBe(false);
    expect(portal.error.code).toBe('UNAUTHORIZED');
  });

  it('locks out after five wrong current passwords on changePassword within 60 seconds', () => {
    setupLegacySheetWithPrehashedPassword({ includeVersionCol: true, versionValue: 'v1' });
    const login = postOp('auth.studentLogin', { studentId: 'STU_LEG', password: 'legacy-pass-1' });
    expect(login.ok).toBe(true);
    const token = login.data.token;

    for (let i = 0; i < 5; i++) {
      const attempt = postOp('student.portal.changePassword', {
        currentPassword: 'wrong-password-' + i,
        newPassword: 'new-pass-2',
      }, token);
      expect(attempt.ok).toBe(false);
      expect(attempt.error.code).toBe('VALIDATION_ERROR');
    }

    const sixth = postOp('student.portal.changePassword', {
      currentPassword: 'legacy-pass-1',
      newPassword: 'new-pass-2',
    }, token);
    expect(sixth.ok).toBe(false);
    expect(sixth.error.code).toBe('RATE_LIMITED');
    assertNoPasswordLeakInResponse('changePassword rate limited', sixth);
  });

  it('allows sign-in when student status is blank', () => {
    setupLegacySheetWithPrehashedPassword({ includeVersionCol: true, versionValue: 'v1', status: '' });
    const login = postOp('auth.studentLogin', { studentId: 'STU_LEG', password: 'legacy-pass-1' });
    expect(login.ok).toBe(true);
    expect(login.data.token).toBeTruthy();
    assertNoPasswordLeakInResponse('blank status login', login);
  });
});

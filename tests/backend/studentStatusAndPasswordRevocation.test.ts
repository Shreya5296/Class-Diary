import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
// @ts-ignore
import ApiEntry from '../../02-backend/apps-script/api/ApiEntry.gs';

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

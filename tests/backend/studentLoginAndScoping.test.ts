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
import SchemaValidator from '../../02-backend/apps-script/sheets/SchemaValidator.gs';
// @ts-ignore
import { SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';

const HEX_64_RE = /[0-9a-f]{64}/i;

function assertNoPasswordLeak(label: string, res: unknown, options?: { omitSessionTokenHexCheck?: boolean }) {
  expect((res as any).ok, `${label} should succeed`).toBe(true);
  const serialized = JSON.stringify(res);
  expect(serialized, `${label} leaked password_hash`).not.toContain('password_hash');
  expect(serialized, `${label} leaked password_salt`).not.toContain('password_salt');
  if (options?.omitSessionTokenHexCheck) {
    // auth.loginWithDashboard returns a legitimate HMAC-SHA256 signed token/sessionToken;
    // verify the rest of the serialized payload contains no 64-char hex string under any key.
    const rawData = (res as any).data || {};
    const { token: _t, sessionToken: _st, ...restData } = rawData;
    const withoutTokens = { ...(res as any), data: restData };
    expect(JSON.stringify(withoutTokens), `${label} leaked 64-char hex digest`).not.toMatch(HEX_64_RE);
  } else {
    expect(serialized, `${label} leaked 64-char hex digest`).not.toMatch(HEX_64_RE);
  }
}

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

describe('Student Login Phase 1 — Auth, Password Hashing & Server-Side Scoping', () => {
  let spreadsheet: MockSpreadsheet;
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

    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    SpreadsheetProvider.setMockSpreadsheet(spreadsheet);
    (globalThis as any).getSpreadsheet = () => spreadsheet;

    // Seed two students with distinct packages, classes, and payments
    const stuSheet = spreadsheet.getSheetByName('Students')!;
    stuSheet.appendRow(['STU_001', 'Aarav Sharma', 'Parent A', '9990001111', 'pa@example.com', '', 'aarav@example.com', 'Piano', 'ACTIVE', 'https://meet.example.com/aarav']);
    stuSheet.appendRow(['STU_002', 'Meera Patel', 'Parent M', '9990002222', 'pm@example.com', '', 'meera@example.com', 'Guitar', 'ACTIVE', 'https://meet.example.com/meera']);

    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    pkgSheet.appendRow(['STU_001', 'Aarav Sharma', 'Monthly', 'INR', 8000, 1000, 8, '2026-12-01', '2027-01-31', '2027-01-31', 60, 'Tue 5:00 PM']);
    pkgSheet.appendRow(['STU_002', 'Meera Patel', 'Quarterly', 'USD', 300, 25, 12, '2026-11-15', '2027-02-15', '2027-02-15', 45, 'Thu 6:00 PM']);

    const clsSheet = spreadsheet.getSheetByName('ClassSessions')!;
    clsSheet.appendRow(['STU_001', 'Aarav Sharma', '2026-12-10', '17:00', 'ATTENDED', 'COMPLETED', true, '', 'Great scales', 60]);
    clsSheet.appendRow(['STU_001', 'Aarav Sharma', '2099-02-05', '17:00', 'NOT_MARKED', 'SCHEDULED', false, '', '', 60]);
    clsSheet.appendRow(['STU_002', 'Meera Patel', '2026-12-12', '18:00', 'NOT_ATTENDED', 'NO_SHOW', true, 'Absent', 'Missed chord practice', 45]);
    clsSheet.appendRow(['STU_002', 'Meera Patel', '2099-03-10', '18:00', 'NOT_MARKED', 'SCHEDULED', false, '', '', 45]);

    const paySheet = spreadsheet.getSheetByName('Payments')!;
    paySheet.appendRow(['STU_001', 'Aarav Sharma', '2026-12-01', 5000, 'INR', 5000, 'PAY_001']);
    paySheet.appendRow(['STU_002', 'Meera Patel', '2026-11-15', 300, 'USD', 25000, 'PAY_002']);
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
  });

  it('stores hashed passwords without touching canonical sheets, and scopes each student strictly to their own data', () => {
    // 1. Admin logs in as usual
    const adminLogin = postOp('auth.login', { key: 'test_admin_secret_key_123' });
    expect(adminLogin.ok).toBe(true);
    const adminToken = adminLogin.data.token;
    expect(adminLogin.data.user.isAdmin).toBe(true);

    // 2. Admin sets passwords for STU_001 and STU_002 (even with identical password, salts must differ)
    const set1 = postOp('students.setPassword', { studentId: 'STU_001', password: 'aarav-secret-pw' }, adminToken);
    expect(set1.ok).toBe(true);
    expect(JSON.stringify(set1)).not.toContain('aarav-secret-pw');
    expect(set1.data.password_hash).toBeUndefined();
    expect(set1.data.password_salt).toBeUndefined();

    const set2 = postOp('students.setPassword', { studentId: 'STU_002', password: 'meera-secret-pw' }, adminToken);
    expect(set2.ok).toBe(true);
    expect(JSON.stringify(set2)).not.toContain('meera-secret-pw');
    expect(set2.data.password_hash).toBeUndefined();
    expect(set2.data.password_salt).toBeUndefined();

    // No separate StudentCredentials sheet is created; columns are appended at the end of Students
    expect(spreadsheet.getSheetByName('StudentCredentials')).toBeNull();
    const schemaCheck = SchemaValidator.validateSpreadsheetSchema(spreadsheet, SheetRegistry);
    expect(schemaCheck.valid).toBe(true);
    const stuHeaders = spreadsheet.getSheetByName('Students')!.getHeaders();
    expect(stuHeaders.slice(0, 10)).toEqual(SheetRegistry.getExpectedHeaders('Students'));
    expect(stuHeaders.slice(10)).toEqual(['password_hash', 'password_salt', 'password_version']);

    const stuRows = spreadsheet.getSheetByName('Students')!.getData();
    expect(stuRows.length).toBe(3); // header + 2 existing students
    expect(stuRows[1][10]).toBeTruthy(); // STU_001 password_hash
    expect(stuRows[1][11]).toBeTruthy(); // STU_001 password_salt
    expect(stuRows[2][10]).toBeTruthy(); // STU_002 password_hash
    expect(stuRows[2][11]).toBeTruthy(); // STU_002 password_salt
    expect(stuRows[1][11]).not.toBe(stuRows[2][11]); // per-student random salt
    expect(JSON.stringify(stuRows)).not.toContain('aarav-secret-pw');
    expect(JSON.stringify(stuRows)).not.toContain('meera-secret-pw');

    // 3. Reject invalid student login
    const badPw = postOp('auth.studentLogin', { studentId: 'STU_001', password: 'wrong-password' });
    expect(badPw.ok).toBe(false);
    expect(badPw.error.code).toBe('UNAUTHORIZED');

    // 4. STU_001 and STU_002 log in separately
    const login1 = postOp('auth.studentLogin', { studentId: 'stu_001', password: 'aarav-secret-pw' });
    expect(login1.ok).toBe(true);
    expect(login1.data.user.studentId).toBe('STU_001');
    expect(login1.data.user.isAdmin).toBe(false);
    const tok1 = login1.data.token;

    const login2 = postOp('auth.studentLogin', { studentId: 'STU_002', password: 'meera-secret-pw' });
    expect(login2.ok).toBe(true);
    expect(login2.data.user.studentId).toBe('STU_002');
    const tok2 = login2.data.token;

    // 5. STU_001 fetches own portal data -> sees ONLY STU_001
    const portal1 = postOp('student.portal.get', {}, tok1);
    expect(portal1.ok).toBe(true);
    expect(portal1.data.student.student_id).toBe('STU_001');
    expect(portal1.data.student.student_name).toBe('Aarav Sharma');
    expect(portal1.data.student.subject).toBe('Piano');
    expect(portal1.data.student.primary_meeting_link).toBe('https://meet.example.com/aarav');
    expect(portal1.data.summary.total_purchased).toBe(8);
    expect(portal1.data.summary.total_consumed).toBe(1);
    expect(portal1.data.summary.classes_remaining).toBe(7);
    expect(portal1.data.summary.package_start_date).toBe('2026-12-01');
    expect(portal1.data.summary.package_end_date).toBe('2027-01-31');
    expect(portal1.data.upcomingClasses.length).toBe(1);
    expect(portal1.data.pastClasses.length).toBe(1);
    expect(portal1.data.pastClasses[0].attendance_status).toBe('ATTENDED');
    expect(portal1.data.payments.length).toBe(1);
    expect(portal1.data.payments[0].amount).toBe(5000);
    expect(portal1.data.balances[0].outstanding).toBe(3000);
    expect(JSON.stringify(portal1)).not.toContain('Meera');
    expect(JSON.stringify(portal1)).not.toContain('STU_002');

    // 6. STU_002 fetches own portal data -> sees ONLY STU_002
    const portal2 = postOp('student.portal.get', {}, tok2);
    expect(portal2.ok).toBe(true);
    expect(portal2.data.student.student_id).toBe('STU_002');
    expect(portal2.data.student.student_name).toBe('Meera Patel');
    expect(portal2.data.student.subject).toBe('Guitar');
    expect(portal2.data.summary.total_purchased).toBe(12);
    expect(portal2.data.summary.total_consumed).toBe(1);
    expect(portal2.data.summary.classes_remaining).toBe(11);
    expect(portal2.data.balances[0].outstanding).toBe(0);
    expect(JSON.stringify(portal2)).not.toContain('Aarav');
    expect(JSON.stringify(portal2)).not.toContain('STU_001');

    // 7. Cross-student access refusal: STU_001 asking for STU_002 is refused
    const crossReq = postOp('student.portal.get', { studentId: 'STU_002' }, tok1);
    expect(crossReq.ok).toBe(false);
    expect(crossReq.error.code).toBe('FORBIDDEN');

    // 8. Admin operation refusal: student token calling any admin op is refused
    for (const adminOp of [
      'students.list',
      'students.update',
      'students.setPassword',
      'reports.dashboardCombined',
      'reports.studentProfileCombined',
      'classes.recordAttendance',
      'payments.create',
    ]) {
      const denied = postOp(adminOp, { studentId: 'STU_001' }, tok1);
      expect(denied.ok).toBe(false);
      expect(denied.error.code).toBe('FORBIDDEN');
    }

    // 9. Clear sheet cache after setPassword (as production does) and assert no endpoint leaks hashes
    SheetCache_clear(spreadsheet.getSheetByName('Students')!);
    expect(stuRows[1][10]).toMatch(HEX_64_RE); // sanity check: stored hash is 64-char hex

    assertNoPasswordLeak('students.setPassword (STU_001)', set1);
    assertNoPasswordLeak('students.setPassword (STU_002)', set2);

    const adminStudents = postOp('students.list', {}, adminToken);
    expect(adminStudents.data.length).toBe(2);
    assertNoPasswordLeak('students.list', adminStudents);

    const adminCombined = postOp('app.combined', {}, adminToken);
    assertNoPasswordLeak('app.combined', adminCombined);

    const dashboardCombined = postOp('dashboard.combined', {}, adminToken);
    assertNoPasswordLeak('dashboard.combined', dashboardCombined);

    const pageCalendar = postOp('page.calendar', {}, adminToken);
    assertNoPasswordLeak('page.calendar', pageCalendar);

    const pageFinances = postOp('page.finances', {}, adminToken);
    assertNoPasswordLeak('page.finances', pageFinances);

    const pageStudents = postOp('page.students', {}, adminToken);
    assertNoPasswordLeak('page.students', pageStudents);

    const loginWithDash = postOp('auth.loginWithDashboard', { key: 'test_admin_secret_key_123' });
    assertNoPasswordLeak('auth.loginWithDashboard', loginWithDash, { omitSessionTokenHexCheck: true });
    // Also confirm the full auth.loginWithDashboard JSON does not contain the actual stored student hashes/salts
    const loginWithDashJson = JSON.stringify(loginWithDash);
    expect(loginWithDashJson).not.toContain(stuRows[1][10]);
    expect(loginWithDashJson).not.toContain(stuRows[1][11]);
    expect(loginWithDashJson).not.toContain(stuRows[2][10]);
    expect(loginWithDashJson).not.toContain(stuRows[2][11]);

    // 10. Updating a student preserves password_hash/password_salt in sheet and strips them from response
    const updRes = postOp('students.update', { studentId: 'STU_001', notes: 'Updated note' }, adminToken);
    assertNoPasswordLeak('students.update', updRes);
    const login1AfterUpd = postOp('auth.studentLogin', { studentId: 'STU_001', password: 'aarav-secret-pw' });
    expect(login1AfterUpd.ok).toBe(true);
  });
});

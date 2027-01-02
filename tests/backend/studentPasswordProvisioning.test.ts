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
import StudentCreds from '../../02-backend/apps-script/auth/StudentCredentialsStore.gs';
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

describe('Student password provisioning & single-read optimization', () => {
  let spreadsheet: MockSpreadsheet;
  let mockCacheStore: Record<string, string>;
  let adminToken: string;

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

    const stuSheet = spreadsheet.getSheetByName('Students')!;
    stuSheet.appendRow(['STU_001', 'Aarav Sharma', 'Parent A', '9990001111', 'pa@example.com', '', 'aarav@example.com', 'Piano', 'ACTIVE', '']);
    stuSheet.appendRow(['STU_002', 'Meera Patel', 'Parent M', '9990002222', 'pm@example.com', '', 'meera@example.com', 'Guitar', 'ACTIVE', '']);

    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    pkgSheet.appendRow(['STU_001', 'Aarav Sharma', 'Monthly', 'INR', 8000, 1000, 8, '2026-12-01', '2027-01-31', '2027-01-31', 60, 'Tue 5:00 PM']);

    const adminLogin = postOp('auth.login', { key: 'test_admin_secret_key_123' });
    adminToken = adminLogin.data.token;
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
  });

  it('generates 6-char passwords excluding ambiguous characters 0, O, o, 1, l, I', () => {
    const ambiguous = /[0Oo1lI]/;
    for (let i = 0; i < 40; i++) {
      const pw = StudentCreds.StudentCredentials_generatePassword(6);
      expect(pw).toHaveLength(6);
      expect(pw).not.toMatch(ambiguous);
    }
  });

  it('students.generatePassword sets password once, hides hash/salt/version, and updates has_password', () => {
    const beforeList = postOp('students.list', {}, adminToken);
    expect(beforeList.ok).toBe(true);
    expect(beforeList.data.every((s: any) => s.has_password === false)).toBe(true);

    const gen = postOp('students.generatePassword', { studentId: 'STU_001' }, adminToken);
    expect(gen.ok).toBe(true);
    expect(gen.data.student_id).toBe('STU_001');
    expect(gen.data.password).toHaveLength(6);
    expect(gen.data.updated_at).toBeTruthy();
    expect(JSON.stringify(gen)).not.toContain('password_hash');
    expect(JSON.stringify(gen)).not.toContain('password_salt');
    expect(JSON.stringify(gen)).not.toContain('password_version');

    const login = postOp('auth.studentLogin', { studentId: 'STU_001', password: gen.data.password });
    expect(login.ok).toBe(true);

    const afterList = postOp('students.list', {}, adminToken);
    const s1 = afterList.data.find((s: any) => s.student_id === 'STU_001');
    const s2 = afterList.data.find((s: any) => s.student_id === 'STU_002');
    expect(s1.has_password).toBe(true);
    expect(s2.has_password).toBe(false);
    expect(s1.password_hash).toBeUndefined();

    const combined = postOp('dashboard.combined', {}, adminToken);
    expect(combined.ok).toBe(true);
    const cs1 = combined.data.students.find((s: any) => s.student_id === 'STU_001');
    const cs2 = combined.data.students.find((s: any) => s.student_id === 'STU_002');
    expect(cs1.has_password).toBe(true);
    expect(cs2.has_password).toBe(false);
    expect(cs1.password_hash).toBeUndefined();
  });

  it('students.generateMissingPasswords generates only for students without password_hash and rejects student tokens', () => {
    const set1 = postOp('students.setPassword', { studentId: 'STU_001', password: 'abcd' }, adminToken);
    expect(set1.ok).toBe(true);

    const bulk = postOp('students.generateMissingPasswords', {}, adminToken);
    expect(bulk.ok).toBe(true);
    expect(bulk.data.generated).toHaveLength(1);
    expect(bulk.data.generated[0].student_id).toBe('STU_002');
    expect(bulk.data.generated[0].student_name).toBe('Meera Patel');
    expect(bulk.data.generated[0].password).toHaveLength(6);
    expect(JSON.stringify(bulk)).not.toContain('password_hash');
    expect(JSON.stringify(bulk)).not.toContain('password_version');

    const stuLogin = postOp('auth.studentLogin', { studentId: 'STU_002', password: bulk.data.generated[0].password });
    expect(stuLogin.ok).toBe(true);

    const forbiddenSingle = postOp('students.generatePassword', { studentId: 'STU_001' }, stuLogin.data.token);
    expect(forbiddenSingle.ok).toBe(false);
    expect(forbiddenSingle.error.code).toBe('FORBIDDEN');

    const forbiddenBulk = postOp('students.generateMissingPasswords', {}, stuLogin.data.token);
    expect(forbiddenBulk.ok).toBe(false);
    expect(forbiddenBulk.error.code).toBe('FORBIDDEN');
  });

  it('reads Students at most once on studentLogin and each sheet at most once on portal.get', () => {
    const set1 = postOp('students.setPassword', { studentId: 'STU_001', password: 'pw12' }, adminToken);
    expect(set1.ok).toBe(true);

    const stuSheet = spreadsheet.getSheetByName('Students')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const clsSheet = spreadsheet.getSheetByName('ClassSessions')!;
    const paySheet = spreadsheet.getSheetByName('Payments')!;

    // Clear cache so we measure fresh sheet reads
    SheetCache_clear(stuSheet);
    SheetCache_clear('Students');
    mockCacheStore = {};

    let stuReads = 0;
    const origStuGetData = stuSheet.getData.bind(stuSheet);
    stuSheet.getData = () => { stuReads++; return origStuGetData(); };

    const login = postOp('auth.studentLogin', { studentId: 'STU_001', password: 'pw12' });
    expect(login.ok).toBe(true);
    expect(stuReads).toBe(1);

    // Clear caches before portal.get
    mockCacheStore = {};
    delete (stuSheet as any)._cachedRows;
    delete (pkgSheet as any)._cachedRows;
    delete (clsSheet as any)._cachedRows;
    delete (paySheet as any)._cachedRows;

    stuReads = 0;
    let pkgReads = 0;
    let clsReads = 0;
    let payReads = 0;
    const origPkg = pkgSheet.getData.bind(pkgSheet); pkgSheet.getData = () => { pkgReads++; return origPkg(); };
    const origCls = clsSheet.getData.bind(clsSheet); clsSheet.getData = () => { clsReads++; return origCls(); };
    const origPay = paySheet.getData.bind(paySheet); paySheet.getData = () => { payReads++; return origPay(); };

    const portal = postOp('student.portal.get', {}, login.data.token);
    expect(portal.ok).toBe(true);
    expect(stuReads).toBe(1);
    expect(pkgReads).toBe(1);
    expect(clsReads).toBe(1);
    expect(payReads).toBe(1);

    const chg = postOp('student.portal.changePassword', { currentPassword: 'pw12', newPassword: 'pw34' }, login.data.token);
    expect(chg.ok).toBe(true);
    expect(chg.data.token).toBeTruthy();
    expect(JSON.stringify(chg)).not.toContain('password_version');
  });

  it('ReportService._readDerivedStudents sets has_password from password_hash and strips secret fields (page.dashboard & page.students)', () => {
    const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');
    const derived = ReportService._readDerivedStudents(
      spreadsheet,
      [
        { student_id: 'STU_001', student_name: 'Aarav', password_hash: 'hash_abc', password_salt: 'salt_1', password_version: 2 },
        { student_id: 'STU_002', student_name: 'Meera', password_hash: '   ', password_salt: 'salt_2', password_version: 1 },
      ],
      [],
      []
    );
    expect(derived[0].has_password).toBe(true);
    expect(derived[1].has_password).toBe(false);
    for (const s of derived) {
      expect(s.password_hash).toBeUndefined();
      expect(s.password_salt).toBeUndefined();
      expect(s.password_version).toBeUndefined();
    }

    const gen = postOp('students.generatePassword', { studentId: 'STU_001' }, adminToken);
    expect(gen.ok).toBe(true);

    for (const op of ['page.dashboard', 'page.students']) {
      const pageRes = postOp(op, {}, adminToken);
      expect(pageRes.ok).toBe(true);
      const p1 = pageRes.data.students.find((s: any) => s.student_id === 'STU_001');
      const p2 = pageRes.data.students.find((s: any) => s.student_id === 'STU_002');
      expect(p1.has_password).toBe(true);
      expect(p2.has_password).toBe(false);
      expect(p1.password_hash).toBeUndefined();
      expect(p1.password_salt).toBeUndefined();
      expect(p1.password_version).toBeUndefined();
    }
  });
});

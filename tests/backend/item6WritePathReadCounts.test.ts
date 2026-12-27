import { describe, it, expect, beforeEach } from 'vitest';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import LockManager from '../../02-backend/apps-script/sheets/LockManager.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

function instrumentSheetReads(sheet: any) {
  let fullReads = 0;
  let rangeReads = 0;
  let setValuesCalls = 0;
  let setBgCalls = 0;
  const origGetDataRange = sheet.getDataRange?.bind(sheet);
  if (origGetDataRange) {
    sheet.getDataRange = () => {
      const r = origGetDataRange();
      const origGetValues = r.getValues.bind(r);
      r.getValues = () => { fullReads++; return origGetValues(); };
      return r;
    };
  }
  const origGetRange = sheet.getRange.bind(sheet);
  sheet.getRange = (row: number, col: number, numRows?: number, numCols?: number) => {
    const r = origGetRange(row, col, numRows, numCols);
    const origGetValues = r.getValues.bind(r);
    r.getValues = () => {
      if ((numRows || 1) > 10) fullReads++;
      else rangeReads++;
      return origGetValues();
    };
    const origSetValues = r.setValues.bind(r);
    r.setValues = (vals: any) => { setValuesCalls++; return origSetValues(vals); };
    if (r.setBackground) {
      const origSetBg = r.setBackground.bind(r);
      r.setBackground = (color: string) => { setBgCalls++; return origSetBg(color); };
    }
    return r;
  };
  return {
    reset: () => { fullReads = 0; rangeReads = 0; setValuesCalls = 0; setBgCalls = 0; },
    stats: () => ({ fullReads, rangeReads, setValuesCalls, setBgCalls }),
  };
}

describe('Item 6: attendance and extra-class write paths avoid redundant ClassSessions reads & recolor RPCs', () => {
  const actor = { actorId: 'admin', email: 'ashreya0502@gmail.com' };
  let ss: MockSpreadsheet;
  let stuId: string;

  beforeEach(() => {
    ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    ClassService._setLockManager?.(LockManager);

    const stu = StudentService.Students_create(ss, {
      student_name: 'Perf Student', parent_name: 'P', parent_phone: '9876509999', status: 'ACTIVE',
    }, actor).data;
    stuId = stu.student_id;
    PackageService.Packages_create(ss, {
      student_id: stuId, plan_type: 'Package', classes_purchased: 4, currency: 'INR',
      start_date: '2026-12-01', end_date: '2026-12-22', class_schedule: 'Sat - 5:00 PM',
    }, actor);
    // Insert 4 target classes + 30 filler rows so full-range reads are clearly counted
    for (let i = 1; i <= 30; i++) {
      const dd = String((i % 28) + 1).padStart(2, '0');
      ClassRepository.Classes_insert(ss, {
        student_id: `STU_FILL_${i}`, student_name: `Fill ${i}`,
        schedule_date: `2026-10-${dd}`, schedule_time: '10:00',
        attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60,
      });
    }
    for (const d of ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']) {
      ClassService.Classes_schedule(ss, { student_id: stuId, schedule_date: d, schedule_time: '17:00' }, actor);
    }
  });

  it('Attended and Not Attended perform <= 1 full ClassSessions read (never re-reading after cache clear)', () => {
    const csSheet = ss.getSheetByName('ClassSessions');
    const meter = instrumentSheetReads(csSheet);
    const all = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId);

    meter.reset();
    const att = ClassService.Classes_complete(ss, {
      class_session_id: all[0].session_id, attendance_status: 'PRESENT', deduct_class: true,
    }, actor);
    expect(att.success).toBe(true);
    const attStats = meter.stats();
    expect(attStats.fullReads).toBeLessThanOrEqual(1);
    expect(attStats.rangeReads).toBeLessThanOrEqual(2);
    expect(attStats.setBgCalls).toBe(1);

    meter.reset();
    const na = ClassService.Classes_complete(ss, {
      class_session_id: all[1].session_id, attendance_status: 'NO_SHOW', deduct_class: false, notes: 'Missed',
    }, actor);
    expect(na.success).toBe(true);
    expect(na.data.replacement_session?.is_makeup).toBe(true);
    const naStats = meter.stats();
    expect(naStats.fullReads).toBeLessThanOrEqual(1); // zero re-read in _insertRecordSorted via preloadedAll
    expect(naStats.setBgCalls).toBeLessThanOrEqual(2);
  });

  it('Extra class with bump avoids re-reading ClassSessions/Packages for status sync and returns updated_package_end_date', () => {
    const csSheet = ss.getSheetByName('ClassSessions');
    const pkgSheet = ss.getSheetByName('Packages');
    const csMeter = instrumentSheetReads(csSheet);
    const pkgMeter = instrumentSheetReads(pkgSheet);

    csMeter.reset();
    pkgMeter.reset();
    const res = ClassService.Classes_schedule(ss, {
      student_id: stuId, schedule_date: '2026-12-05', schedule_time: '15:00',
      topic: 'Math (Extra Class)', allow_bump_last_reserved: true,
    }, actor);
    expect(res.success).toBe(true);
    expect(res.data.updated_package_end_date).toBe('2026-12-15');
    expect(res.data.bumped_session?.deleted).toBe(true);
    expect(csMeter.stats().fullReads).toBeLessThanOrEqual(1); // zero re-read after bump delete!
    expect(csMeter.stats().setBgCalls).toBe(1); // single background write (no duplicate recolor)
    expect(pkgMeter.stats().fullReads).toBeLessThanOrEqual(1);
  });
});

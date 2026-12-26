import { describe, it, expect, beforeEach } from 'vitest';
import { setupExtraClassTestEnvironment } from './extraClassBackendTestHarness';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';

describe('Backend Extra-Class Entitlement — Reserved Slot Bump Logic', () => {
  let env: ReturnType<typeof setupExtraClassTestEnvironment>;

  beforeEach(() => {
    env = setupExtraClassTestEnvironment();
  });

  it('1. All credits reserved: bumps last scheduled class without consuming credit and books extra class', () => {
    // 10 classes purchased
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '10-Class Pack', purchased_classes: 10, plan_type: 'PACKAGE'
    }, env.actor);

    // 4 classes consumed (completed + attended)
    for (let i = 1; i <= 4; i++) {
      const day = i < 10 ? `0${i}` : `${i}`;
      const sched = ClassService.Classes_schedule(env.spreadsheet, {
        student_id: env.studentAId,
        scheduled_start: `2026-11-${day}T10:00:00.000Z`,
        scheduled_end: `2026-11-${day}T11:00:00.000Z`,
        schedule_date: `2026-11-${day}`,
        schedule_time: '10:00'
      }, env.actor);
      expect(sched.success).toBe(true);

      const comp = ClassService.Classes_complete(env.spreadsheet, {
        class_session_id: sched.data.class_session_id,
        attendance_status: 'PRESENT',
        deduct_class: true
      }, env.actor);
      expect(comp.success).toBe(true);
    }

    // 6 classes scheduled (all remaining 6 reserved)
    for (let j = 10; j <= 15; j++) {
      const sched = ClassService.Classes_schedule(env.spreadsheet, {
        student_id: env.studentAId,
        scheduled_start: `2026-12-${j}T10:00:00.000Z`,
        scheduled_end: `2026-12-${j}T11:00:00.000Z`,
        schedule_date: `2026-12-${j}`,
        schedule_time: '10:00'
      }, env.actor);
      expect(sched.success).toBe(true);
    }

    const preBal = env.getBackendAvailableBalance(env.studentAId);
    expect(preBal.totalPurchased).toBe(10);
    expect(preBal.consumed).toBe(4);
    expect(preBal.reserved).toBe(6);
    expect(preBal.available).toBe(0);

    // Extra class on 2026-12-08 with allow_bump_last_reserved: true
    const extraSched = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId,
      schedule_date: '2026-12-08',
      schedule_time: '14:00',
      scheduled_start: '2026-12-08T14:00:00.000Z',
      scheduled_end: '2026-12-08T15:00:00.000Z',
      topic: 'Math (Extra Class)',
      allow_bump_last_reserved: true
    }, env.actor);

    expect(extraSched.success).toBe(true);
    expect(extraSched.data.schedule_date).toBe('2026-12-08');

    // Verify last class (2026-12-15) was deleted outright (not marked CANCELLED)
    const all = ClassRepository.Classes_getAll(env.spreadsheet);
    expect(all.find((s: any) => s.schedule_date === '2026-12-15')).toBeUndefined();
    expect(all.some((s: any) => s.session_status === 'CANCELLED' || s.attendance_status === 'CANCELLED')).toBe(false);
    expect(all).toHaveLength(10);
    expect(extraSched.data.bumped_session?.deleted).toBe(true);

    // Totals net out: 10 purchased = 4 consumed + 6 live scheduled (5 remaining original + 1 extra)
    const postBal = env.getBackendAvailableBalance(env.studentAId);
    expect(postBal.totalPurchased).toBe(10);
    expect(postBal.consumed).toBe(4);
    expect(postBal.reserved).toBe(6);
    expect(postBal.available).toBe(0);
  });

  it('2. Zero credits and nothing scheduled: fails closed with zero writes', () => {
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '1-Class Pack', purchased_classes: 1, plan_type: 'PACKAGE'
    }, env.actor);

    // Consume the only class
    const sched = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId,
      scheduled_start: '2026-11-01T10:00:00.000Z',
      scheduled_end: '2026-11-01T11:00:00.000Z',
      schedule_date: '2026-11-01',
      schedule_time: '10:00'
    }, env.actor);
    ClassService.Classes_complete(env.spreadsheet, {
      class_session_id: sched.data.class_session_id,
      attendance_status: 'PRESENT',
      deduct_class: true
    }, env.actor);

    const rowsBefore = JSON.stringify(ClassRepository.Classes_getAll(env.spreadsheet));

    const extraRes = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId,
      schedule_date: '2026-11-10',
      schedule_time: '10:00',
      allow_bump_last_reserved: true
    }, env.actor);

    expect(extraRes.success).toBe(false);
    expect(extraRes.code).toBe('INSUFFICIENT_PACKAGE_CREDITS');

    const rowsAfter = JSON.stringify(ClassRepository.Classes_getAll(env.spreadsheet));
    expect(rowsAfter).toBe(rowsBefore);
  });

  it('3. Multiple packages: bump picks globally latest live scheduled row regardless of package', () => {
    // Package 1 (starts Nov 1, 2 classes)
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: 'Pack 1', purchased_classes: 2, plan_type: 'PACKAGE', start_date: '2026-11-01'
    }, env.actor);
    // Package 2 (starts Dec 1, 2 classes)
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: 'Pack 2', purchased_classes: 2, plan_type: 'PACKAGE', start_date: '2026-12-01'
    }, env.actor);

    // 4 classes scheduled across dates
    const dates = ['2026-11-05', '2026-11-12', '2026-12-05', '2026-12-19'];
    for (const d of dates) {
      ClassService.Classes_schedule(env.spreadsheet, {
        student_id: env.studentAId,
        schedule_date: d,
        schedule_time: '10:00'
      }, env.actor);
    }

    const preBal = env.getBackendAvailableBalance(env.studentAId);
    expect(preBal.available).toBe(0);
    expect(preBal.reserved).toBe(4);

    // Schedule extra class with bump flag
    const res = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId,
      schedule_date: '2026-11-20',
      schedule_time: '14:00',
      allow_bump_last_reserved: true
    }, env.actor);

    expect(res.success).toBe(true);

    const all = ClassRepository.Classes_getAll(env.spreadsheet);
    // The globally latest class (2026-12-19 from Package 2) is deleted outright
    expect(all.find((s: any) => s.schedule_date === '2026-12-19')).toBeUndefined();
    expect(all).toHaveLength(4);
    expect(all.some((s: any) => s.session_status === 'CANCELLED' || s.attendance_status === 'CANCELLED')).toBe(false);

    // The earlier sessions and new extra class remain SCHEDULED
    for (const d of ['2026-11-05', '2026-11-12', '2026-11-20', '2026-12-05']) {
      const s = all.find((row: any) => row.schedule_date === d);
      expect(s.session_status).toBe('SCHEDULED');
    }
  });

  it('4. Without flag: current behavior unchanged (fails closed, zero writes)', () => {
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '2-Class Pack', purchased_classes: 2, plan_type: 'PACKAGE'
    }, env.actor);

    ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2026-11-05', schedule_time: '10:00'
    }, env.actor);
    ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2026-11-12', schedule_time: '10:00'
    }, env.actor);

    const rowsBefore = JSON.stringify(ClassRepository.Classes_getAll(env.spreadsheet));

    const res = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2026-11-20', schedule_time: '10:00'
    }, env.actor);

    expect(res.success).toBe(false);
    expect(res.code).toBe('INSUFFICIENT_PACKAGE_CREDITS');

    const rowsAfter = JSON.stringify(ClassRepository.Classes_getAll(env.spreadsheet));
    expect(rowsAfter).toBe(rowsBefore);
  });

  it('5. Tie on date+time: highest _rowIndex loses its slot', () => {
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '2-Class Pack', purchased_classes: 2, plan_type: 'PACKAGE'
    }, env.actor);

    // Schedule two classes on the same day but different times
    const s1 = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2026-12-10', schedule_time: '10:00'
    }, env.actor);
    const s2 = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2026-12-10', schedule_time: '14:00'
    }, env.actor);

    // Suppose we now manually adjust s1 time to 14:00 to simulate tie on date+time with different row indices
    const sheet = env.spreadsheet.getSheetByName('ClassSessions');
    // s1 is row 2, s2 is row 3
    const allBefore = ClassRepository.Classes_getAll(env.spreadsheet);
    expect(allBefore.length).toBe(2);

    // Force both to have schedule_date '2026-12-10' and schedule_time '14:00'
    ClassRepository.Classes_update(env.spreadsheet, s1.data.class_session_id, {
      _rowIndex: allBefore[0]._rowIndex,
      student_id: env.studentAId,
      schedule_time: '14:00'
    });

    const rowsTied = ClassRepository.Classes_getAll(env.spreadsheet);
    expect(rowsTied[0].schedule_date).toBe('2026-12-10');
    expect(rowsTied[0].schedule_time).toBe('14:00');
    expect(rowsTied[1].schedule_date).toBe('2026-12-10');
    expect(rowsTied[1].schedule_time).toBe('14:00');
    expect(rowsTied[1]._rowIndex).toBeGreaterThan(rowsTied[0]._rowIndex);

    // Extra class with allow_bump_last_reserved
    const res = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId,
      schedule_date: '2026-12-05',
      schedule_time: '11:00',
      allow_bump_last_reserved: true
    }, env.actor);

    expect(res.success).toBe(true);

    const rowsAfter = ClassRepository.Classes_getAll(env.spreadsheet);
    // Exactly 2 rows remain: 2026-12-05 (extra) and the lower-rowIndex 2026-12-10 session
    expect(rowsAfter).toHaveLength(2);
    expect(rowsAfter.some((r: any) => r.session_status === 'CANCELLED')).toBe(false);
    const remaining10 = rowsAfter.filter((r: any) => r.schedule_date === '2026-12-10');
    expect(remaining10).toHaveLength(1);
    expect(remaining10[0].session_status).toBe('SCHEDULED');
    expect(rowsAfter.find((r: any) => r.schedule_date === '2026-12-05')?.session_status).toBe('SCHEDULED');
  });

  it('6. 4-class package (2, 9, 16, 23 Jan): adding extra class on 10 Jan deletes 23 Jan outright leaving 4 classes', () => {
    PackageService.Packages_create(env.spreadsheet, {
      student_id: env.studentAId, package_name: '4-Class Pack', purchased_classes: 4, plan_type: 'PACKAGE',
      start_date: '2027-01-02', end_date: '2027-01-23',
    }, env.actor);

    for (const d of ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23']) {
      const res = ClassService.Classes_schedule(env.spreadsheet, {
        student_id: env.studentAId, schedule_date: d, schedule_time: '17:00',
      }, env.actor);
      expect(res.success).toBe(true);
    }

    const extraRes = ClassService.Classes_schedule(env.spreadsheet, {
      student_id: env.studentAId, schedule_date: '2027-01-10', schedule_time: '15:00',
      topic: 'Math (Extra Class)', allow_bump_last_reserved: true,
    }, env.actor);
    expect(extraRes.success).toBe(true);

    const all = ClassRepository.Classes_getAll(env.spreadsheet);
    expect(all.map((s: any) => s.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);
    expect(all.some((s: any) => s.schedule_date === '2027-01-23')).toBe(false);
    expect(all.some((s: any) => s.session_status === 'CANCELLED' || s.attendance_status === 'CANCELLED')).toBe(false);

    const bal = env.getBackendAvailableBalance(env.studentAId);
    expect(bal.totalPurchased).toBe(4);
    expect(bal.consumed).toBe(0);
    expect(bal.reserved).toBe(4);
    expect(bal.available).toBe(0);
  });
});

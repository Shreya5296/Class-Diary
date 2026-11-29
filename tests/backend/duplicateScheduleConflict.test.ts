import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';

const { registerStudentOperations } = require('../../02-backend/apps-script/students/StudentHandlers.gs');
const { registerPackageOperations } = require('../../02-backend/apps-script/packages/PackageHandlers.gs');
const { registerClassOperations } = require('../../02-backend/apps-script/classes/ClassHandlers.gs');
const { Classes_getAll } = require('../../02-backend/apps-script/classes/ClassRepository.gs');

describe('Fix 1: Duplicate class scheduling conflict handling', () => {
  let spreadsheet: any;
  const registry: Record<string, Function> = {};
  const mockRouter = {
    registerOperation: (name: string, fn: Function) => {
      registry[name] = fn;
    },
  };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    registerStudentOperations(mockRouter);
    registerPackageOperations(mockRouter);
    registerClassOperations(mockRouter);
  });

  it('returns SCHEDULING_CONFLICT when classes.schedule is called for an existing class', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Conflict Student', phone: '9888877777', parent_name: 'Conflict Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_stu',
    });
    const studentId = studentRes.data.student_id;

    // 1. Schedule first class
    const firstSched = registry['classes.schedule']({
      spreadsheet,
      payload: {
        student_id: studentId,
        schedule_date: '2026-12-05',
        schedule_time: '14:00',
        duration_minutes: 60,
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_sched_1',
    });
    expect(firstSched.success).toBe(true);

    // 2. Schedule the exact same class again
    const dupSched = registry['classes.schedule']({
      spreadsheet,
      payload: {
        student_id: studentId,
        schedule_date: '2026-12-05',
        schedule_time: '14:00',
        duration_minutes: 60,
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_sched_2',
    });

    expect(dupSched.success).toBe(false);
    expect(dupSched.code).toBe('SCHEDULING_CONFLICT');
    expect(dupSched.message).toContain('This class is already scheduled for Conflict Student on 2026-12-05 at 14:00.');

    // Only one row exists in the datastore
    const allSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(allSessions.length).toBe(1);
  });

  it('keeps idempotent skip behavior for classes.batchSchedule', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Batch Student', phone: '9777766666', parent_name: 'Batch Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_b_stu',
    });
    const studentId = studentRes.data.student_id;

    // Batch schedule 2 sessions, with one duplicate
    const batchRes = registry['classes.batchSchedule']({
      spreadsheet,
      payload: {
        student_id: studentId,
        sessions: [
          { schedule_date: '2026-12-06', schedule_time: '10:00' },
          { schedule_date: '2026-12-06', schedule_time: '10:00' }, // duplicate in batch
          { schedule_date: '2026-12-07', schedule_time: '10:00' },
        ],
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_batch_1',
    });

    expect(batchRes.success).toBe(true);
    expect(batchRes.count).toBe(2);
    expect(batchRes.data.length).toBe(2);

    // Running batchSchedule again with same sessions should succeed idempotently and insert 0
    const batchRes2 = registry['classes.batchSchedule']({
      spreadsheet,
      payload: {
        student_id: studentId,
        sessions: [
          { schedule_date: '2026-12-06', schedule_time: '10:00' },
          { schedule_date: '2026-12-07', schedule_time: '10:00' },
        ],
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_batch_2',
    });

    expect(batchRes2.success).toBe(true);
    expect(batchRes2.count).toBe(0);
    expect(batchRes2.data.length).toBe(0);
  });
});

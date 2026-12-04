import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { isFutureSession } from '../../src/domains/classes/sessionFutureValidator';
import { handleMockClassRecordAttendance } from '../../src/api/mockClassOperations';
import { MOCK_CLASSES } from '../../src/api/mockDataInitial';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('Item 4: Dashboard TodayClassesSection Attended / No-Show Buttons & Sync', () => {
  const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');

  beforeEach(() => {
    for (const c of MOCK_CLASSES) {
      if (c.session_id === 'cls_today_sync_test') {
        const idx = MOCK_CLASSES.indexOf(c);
        if (idx !== -1) MOCK_CLASSES.splice(idx, 1);
      }
    }
  });

  it('renders Attended, No-Show, and Join Class on scheduled Today class rows', () => {
    const futureStart = new Date(Date.now() + 2 * 3600000).toISOString();
    const sessions: ClassSession[] = [
      {
        session_id: 'cls_1', student_id: 'stu_1', student_name: 'Aarav',
        schedule_date: todayKey, schedule_time: '16:00', start_time: '16:00',
        scheduled_start: futureStart, duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', meeting_url: 'https://meet.google.com/abc-defg-hij',
      },
      {
        session_id: 'cls_2', student_id: 'stu_2', student_name: 'Diya',
        schedule_date: todayKey, schedule_time: '18:00', start_time: '18:00',
        scheduled_start: futureStart, duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', meeting_url: 'https://meet.google.com/xyz-uvwx-yz',
      },
    ];

    const html = renderToString(
      <TodayClassesSection
        classes={sessions}
        selectedDateKey={todayKey}
        activeTz="Asia/Kolkata"
      />
    );

    expect(html).toContain('Join Class');
    expect(html.match(/Attended/g)?.length).toBe(2);
    expect(html.match(/No-Show/g)?.length).toBe(2);
  });

  it('enforces future-class guard on Attended and mandatory notes on No-Show, syncing Attendance Pending live', () => {
    const pastStart = new Date(Date.now() - 3 * 3600000).toISOString();
    const futureStart = new Date(Date.now() + 3 * 3600000).toISOString();

    expect(isFutureSession({ scheduled_start: futureStart })).toBe(true);
    expect(isFutureSession({ scheduled_start: pastStart })).toBe(false);

    const overdueTodaySession: ClassSession = {
      session_id: 'cls_today_sync_test',
      student_id: 'stu_sync',
      student_name: 'Sync Student',
      schedule_date: todayKey,
      schedule_time: '10:00',
      start_time: '10:00',
      scheduled_start: pastStart,
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
    };
    MOCK_CLASSES.push(overdueTodaySession as any);

    // Before marking: appears in Attendance Pending alerts AND shows action buttons in TodayClassesSection
    const alertsBefore = generateAttentionAlerts({
      students: [{ student_id: 'stu_sync', student_name: 'Sync Student', status: 'ACTIVE' }],
      sessions: [overdueTodaySession],
      activeTz: 'Asia/Kolkata',
      currentTimestampMs: Date.now(),
    });
    expect(alertsBefore.some((a) => a.category === 'attendance' && a.sessionId === 'cls_today_sync_test')).toBe(true);

    // Empty notes on NO_SHOW is rejected
    expect(() =>
      handleMockClassRecordAttendance({ session_id: 'cls_today_sync_test', outcome: 'NO_SHOW', session_notes: '   ' })
    ).toThrow(/Notes are required/);

    // Mark NO_SHOW with valid notes -> deduct_class: false, alert removed, TodayClassesSection shows No-Show badge
    const marked = handleMockClassRecordAttendance({
      session_id: 'cls_today_sync_test',
      outcome: 'NO_SHOW',
      attendance_status: 'NO_SHOW',
      session_notes: 'Student did not join',
    }) as ClassSession;

    expect(marked.session_status).toBe('COMPLETED');
    expect(marked.attendance_status).toBe('NO_SHOW');
    expect(marked.deduct_class).toBe(false);

    const alertsAfter = generateAttentionAlerts({
      students: [{ student_id: 'stu_sync', student_name: 'Sync Student', status: 'ACTIVE' }],
      sessions: [marked],
      activeTz: 'Asia/Kolkata',
      currentTimestampMs: Date.now(),
    });
    expect(alertsAfter.some((a) => a.category === 'attendance' && a.sessionId === 'cls_today_sync_test')).toBe(false);

    const htmlAfter = renderToString(
      <TodayClassesSection
        classes={[marked]}
        selectedDateKey={todayKey}
        activeTz="Asia/Kolkata"
      />
    );
    expect(htmlAfter).toContain('No-Show');
    expect(htmlAfter).not.toContain('Attended');
  });
});

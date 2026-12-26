import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateAttentionAlerts } from '../../src/domains/dashboard/attentionAlerts';
import { ThingsThatNeedAttention } from '../../src/domains/dashboard/ThingsThatNeedAttention';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { TodayClassActions } from '../../src/domains/dashboard/TodayClassActions';
import { setClassesNavigationTarget, consumeClassesNavigationTarget } from '../../src/domains/classes/classesNavTarget';
import { Student } from '../../src/domains/students/studentTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'mock_token', user: { email: 'admin@example.com' } }),
}));

function makePastSession(id: string, studentId: string, dateStr: string, overrides: Partial<ClassSession> = {}): ClassSession {
  return {
    session_id: id,
    student_id: studentId,
    student_name: 'Aarav Rao',
    schedule_date: dateStr,
    schedule_time: '18:30',
    start_time: '18:30',
    duration_minutes: 60,
    status: 'SCHEDULED',
    session_status: 'SCHEDULED',
    attendance_status: 'NOT_MARKED',
    ...overrides,
  };
}

describe('v88 Addendum Item 1: Dashboard attendance alert grouping', () => {
  const stu: Student = {
    student_id: 'STU_GRP_1',
    student_name: 'Aarav Rao',
    status: 'ACTIVE',
    primary_meeting_link: 'https://meet.google.com/abc-defg-hij',
  };
  const scheds = [{ schedule_id: 'sc1', student_id: 'STU_GRP_1', day_of_week: 'MONDAY', start_time: '18:30', end_time: '19:30' }];
  const pkgs = [{ student_id: 'STU_GRP_1', classes_purchased: 50, consumed_classes: 0, status: 'ACTIVE' }] as any;
  const nowMs = new Date('2026-12-05T21:00:00+05:30').getTime();

  it('collapses 10 unmarked past classes into 1 summary alert with oldest/newest dates and badge count 1', () => {
    const dates = [
      '2026-04-12', '2026-04-19', '2026-05-03', '2026-05-10', '2026-06-07',
      '2026-07-12', '2026-08-09', '2026-09-13', '2026-10-18', '2026-12-04',
    ];
    const sessions = dates.map((d, idx) => makePastSession(`s_${idx}`, 'STU_GRP_1', d));
    const alerts = generateAttentionAlerts({
      students: [stu], schedules: scheds, meetingLinks: [], packages: pkgs, sessions, currentTimestampMs: nowMs,
    });
    const attAlerts = alerts.filter((a) => a.category === 'attendance');
    expect(attAlerts).toHaveLength(1);
    expect(attAlerts[0].reason).toBe('10 past classes not marked');
    expect(attAlerts[0].unmarkedCount).toBe(10);
    expect(attAlerts[0].oldestDate).toBe('2026-04-12');
    expect(attAlerts[0].newestDate).toBe('2026-12-04');
    expect(attAlerts[0].formattedDateRange).toBe('12 Apr 2026 to 4 Dec 2026');
    expect(attAlerts[0].actionLabel).toBe('Open Past Classes');
    expect(attAlerts[0].urgency).toBe('pending');

    const html = renderToStaticMarkup(
      React.createElement(ThingsThatNeedAttention, { alerts, onNavigate: () => {} })
    );
    expect(html).toContain('Aarav Rao');
    expect(html).toContain('10 past classes not marked');
    expect(html).toContain('12 Apr 2026 to 4 Dec 2026');
    expect(html).toContain('Open Past Classes →');
    // Badge count equals number of alerts shown (1)
    expect(html).toContain('>1</span>');
    expect(html).not.toContain('Present');

    // Navigation target sets studentId and past tab
    setClassesNavigationTarget({ studentId: attAlerts[0].studentId, tab: 'past' });
    expect(consumeClassesNavigationTarget()).toEqual({ studentId: 'STU_GRP_1', tab: 'past' });
    expect(consumeClassesNavigationTarget()).toBeNull();
  });

  it('keeps 3 normal inline alerts when student has 3 unmarked past classes', () => {
    const sessions = [
      makePastSession('s_1', 'STU_GRP_1', '2026-11-10'),
      makePastSession('s_2', 'STU_GRP_1', '2026-11-17'),
      makePastSession('s_3', 'STU_GRP_1', '2026-11-24'),
    ];
    const alerts = generateAttentionAlerts({
      students: [stu], schedules: scheds, meetingLinks: [], packages: pkgs, sessions, currentTimestampMs: nowMs,
    });
    const attAlerts = alerts.filter((a) => a.category === 'attendance');
    expect(attAlerts).toHaveLength(3);
    expect(attAlerts.every((a) => !a.isGroupedAttendanceSummary && a.actionLabel === 'Mark Attendance')).toBe(true);
  });

  it('skips 2 cancelled and 1 attended out of 5 past classes, giving 2 normal alerts', () => {
    const sessions = [
      makePastSession('s_1', 'STU_GRP_1', '2026-11-01'),
      makePastSession('s_2', 'STU_GRP_1', '2026-11-08'),
      makePastSession('s_3', 'STU_GRP_1', '2026-11-15', { status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' }),
      makePastSession('s_4', 'STU_GRP_1', '2026-11-22', { status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' }),
      makePastSession('s_5', 'STU_GRP_1', '2026-11-29', { status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' }),
    ];
    const alerts = generateAttentionAlerts({
      students: [stu], schedules: scheds, meetingLinks: [], packages: pkgs, sessions, currentTimestampMs: nowMs,
    });
    const attAlerts = alerts.filter((a) => a.category === 'attendance');
    expect(attAlerts).toHaveLength(2);
    expect(attAlerts.every((a) => !a.isGroupedAttendanceSummary)).toBe(true);
  });
});

describe('v88 Addendum Item 2: No Join Class button on cancelled or completed classes', () => {
  const baseStudent: Student = {
    student_id: 'STU_JOIN_1',
    student_name: 'Diya Patel',
    subject: 'Math',
    status: 'ACTIVE',
    primary_meeting_link: 'https://meet.google.com/valid-link',
  };

  it('renders Cancelled badge and no Join Class button (enabled or disabled) for a cancelled imminent class', () => {
    const cancelledSession: ClassSession = {
      session_id: 'cls_canc_1',
      student_id: 'STU_JOIN_1',
      student_name: 'Diya Patel',
      schedule_date: '2026-12-05',
      schedule_time: '18:00',
      start_time: '18:00',
      duration_minutes: 60,
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
      meeting_url: 'https://meet.google.com/valid-link',
    };

    const sectionHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [cancelledSession],
        students: [baseStudent],
        selectedDateKey: '2026-12-05',
      })
    );
    expect(sectionHtml).toContain('Not Attended');
    expect(sectionHtml).not.toContain('Join Class');

    const actionsHtml = renderToStaticMarkup(
      React.createElement(TodayClassActions, {
        session: cancelledSession,
        joinUrl: 'https://meet.google.com/valid-link',
        canJoin: false,
        isImminent: true,
      })
    );
    expect(actionsHtml).toContain('Not Attended');
    expect(actionsHtml).not.toContain('Join Class');
  });

  it('still shows Join Class for a normal scheduled imminent class and hides it for a completed class', () => {
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const scheduledSession: ClassSession = {
      session_id: 'cls_sched_1',
      student_id: 'STU_JOIN_1',
      student_name: 'Diya Patel',
      schedule_date: todayKey,
      schedule_time: '19:00',
      start_time: '19:00',
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      meeting_url: 'https://meet.google.com/valid-link',
    };

    const scheduledHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [scheduledSession],
        students: [baseStudent],
        selectedDateKey: todayKey,
      })
    );
    expect(scheduledHtml).toContain('Join Class ↗');

    const completedSession: ClassSession = {
      ...scheduledSession,
      session_id: 'cls_done_1',
      status: 'COMPLETED',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
    };

    const completedHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [completedSession],
        students: [baseStudent],
        selectedDateKey: todayKey,
      })
    );
    expect(completedHtml).toContain('Attended');
    expect(completedHtml).not.toContain('Join Class');
  });
});

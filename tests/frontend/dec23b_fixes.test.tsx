import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { getClassStatusTag } from '../../src/domains/dashboard/upcomingClassSplit';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import type { ClassSession } from '../../src/domains/classes/classTypes';

describe('Dec 23b Fix Round', () => {
  it('Item 1: Dashboard class rows omit the Scheduled label while preserving other status labels', () => {
    const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');
    const makeSession = (overrides: Partial<ClassSession>): ClassSession => ({
      session_id: 's1',
      student_id: 'stu_1',
      student_name: 'Student',
      schedule_date: todayKey,
      schedule_time: '10:00',
      start_time: '10:00',
      duration_minutes: 60,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
      attendance_status: 'NOT_MARKED',
      ...overrides,
    });

    const next = makeSession({ session_id: 's1', student_name: 'Next', start_time: '10:00', schedule_time: '10:00' });
    const later = makeSession({ session_id: 's2', student_name: 'Later', start_time: '12:00', schedule_time: '12:00' });
    const cancelled = makeSession({ session_id: 's3', student_name: 'Canc', start_time: '14:00', schedule_time: '14:00', status: 'CANCELLED', session_status: 'CANCELLED' });
    const attended = makeSession({ session_id: 's4', student_name: 'Att', start_time: '15:00', schedule_time: '15:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' });
    const noShow = makeSession({ session_id: 's5', student_name: 'Miss', start_time: '16:00', schedule_time: '16:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' });

    expect(getClassStatusTag(later)).toBe('');
    expect(getClassStatusTag(cancelled)).toBe('Cancelled');
    expect(getClassStatusTag(attended)).toBe('Attended');
    expect(getClassStatusTag(noShow)).toBe('Not Attended');

    const html = renderToStaticMarkup(
      <TodayClassesSection classes={[next, later, cancelled, attended, noShow]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(html).not.toMatch(/•\s*Scheduled/i);
    expect(html).toContain('• Cancelled');
    expect(html).toContain('• Attended');
    expect(html).toContain('• Not Attended');
  });
});

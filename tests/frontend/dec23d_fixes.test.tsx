import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { DayCalendarView } from '../../src/domains/calendar/DayCalendarView';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { getJoinClassState } from '../../src/domains/classes/joinClassState';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { formatMakeupNeededLabel } from '../../src/domains/students/classBalanceFormatter';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { ClassBalanceCell } from '../../src/domains/classes/ClassBalanceCell';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { toInputDateFormat } from '../../src/lib/dateFormat';

describe('Dec 23d Frontend Fixes (Items 1-5, 7)', () => {
  it('Item 1: LAST CLASS caption and note inherit typeface and use the app size scale', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/domains/dashboard/todayClassesSection.module.css'),
      'utf8'
    );
    expect(css).toMatch(/\.lastClassCaption\s*\{[^}]*font-family:\s*inherit;[^}]*font-size:\s*var\(--font-size-xs\);[^}]*letter-spacing:\s*0\.05em;[^}]*text-transform:\s*uppercase;/);
    expect(css).toMatch(/\.lastClassNote\s*\{[^}]*font-family:\s*inherit;[^}]*font-size:\s*var\(--font-size-sm\);[^}]*letter-spacing:\s*inherit;/);
    expect(css).toContain('.lastClassBlock');
  });

  it('Item 2: removes "No more classes on this day" wrapper on non-today dates while keeping today line', () => {
    const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');
    const pastKey = '2026-12-10';
    const mkDone = (date: string): ClassSession => ({
      session_id: `done_${date}`, student_id: 'S1', student_name: 'Maya',
      schedule_date: date, schedule_time: '10:00', start_time: '10:00',
      duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
    });

    const pastHtml = renderToStaticMarkup(
      <TodayClassesSection classes={[mkDone(pastKey)]} selectedDateKey={pastKey} activeTz="Asia/Kolkata" />
    );
    expect(pastHtml).not.toContain('No more classes on this day');
    expect(pastHtml).not.toContain('No more classes today');
    expect(pastHtml).not.toContain('noMoreCard');
    expect(pastHtml).toContain('Go to Today');
    expect(pastHtml).toContain('Maya');

    const todayHtml = renderToStaticMarkup(
      <TodayClassesSection classes={[mkDone(todayKey)]} selectedDateKey={todayKey} activeTz="Asia/Kolkata" />
    );
    expect(todayHtml).toContain('Maya');
    expect(todayHtml).toContain('Attended');
    expect(todayHtml).not.toContain('No more classes today');
  });

  it('Item 3: constrains DayCalendarView wrapper to max-width 1024px centered', () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), 'src/domains/calendar/calendarViews.module.css'),
      'utf8'
    );
    expect(css).toMatch(/\.dayViewWrap\s*\{[^}]*max-width:\s*1024px;[^}]*margin:\s*0 auto;/);
  });

  it('Item 4 & Item 5: removes Upcoming chip and follows shared dashboard Join Class rule in Day view', () => {
    const futureDate = '2099-05-10';
    const cols = buildDayColumns({
      datedSessions: [
        {
          session_id: 'f1', student_id: 'S1', student_name: 'Rehaan',
          schedule_date: futureDate, schedule_time: '18:30', start_time: '18:30',
          duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
          meeting_url: 'https://meet.google.com/abc-defg-hij',
        } as ClassSession,
        {
          session_id: 'f2', student_id: 'S2', student_name: 'Viwaan',
          schedule_date: futureDate, schedule_time: '19:30', start_time: '19:30',
          duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
          meeting_url: '',
        } as ClassSession,
        {
          session_id: 'f3', student_id: 'S3', student_name: 'Maya',
          schedule_date: futureDate, schedule_time: '20:30', start_time: '20:30',
          duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
          attendance_status: 'PRESENT', meeting_url: 'https://meet.google.com/xyz-uvwx-yz',
        } as ClassSession,
      ],
      recurringSchedules: [],
      students: [],
      weekDates: [futureDate],
      activeTz: 'Asia/Kolkata',
    });

    const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');
    const events = cols[0].events;
    expect(events[0].canJoin).toBe(false); // future date -> Join hidden
    expect(events[1].canJoin).toBe(false); // upcoming without URL
    expect(events[2].canJoin).toBe(false); // finished/attended

    expect(getJoinClassState({ session: { session_status: 'SCHEDULED', schedule_date: todayKey }, joinUrl: 'https://meet.google.com/a', todayKey }).mode).toBe('enabled');
    expect(getJoinClassState({ session: { session_status: 'SCHEDULED', schedule_date: futureDate }, joinUrl: 'https://meet.google.com/a', todayKey }).mode).toBe('hidden');
    expect(getJoinClassState({ session: { session_status: 'SCHEDULED', schedule_date: todayKey }, joinUrl: 'javascript:alert(1)', todayKey }).mode).toBe('disabled');
    expect(getJoinClassState({ session: { session_status: 'SCHEDULED', schedule_date: todayKey }, joinUrl: '', todayKey }).mode).toBe('disabled');
    expect(getJoinClassState({ session: { session_status: 'COMPLETED', attendance_status: 'PRESENT', schedule_date: todayKey }, joinUrl: 'https://meet.google.com/a', todayKey }).mode).toBe('hidden');

    const html = renderToStaticMarkup(<DayCalendarView selectedDateStr={futureDate} events={events} />);
    const dayBody = html.split('aria-label="Calendar status legend"')[0];
    expect(dayBody).not.toMatch(/>\s*Upcoming\s*</);
    expect(dayBody).not.toContain('Join Class');
    expect(dayBody).toContain('Attended');
    expect(dayBody).toContain('Status');
  });

  it('Item 7: renders pending make-up wording on Students row and scheduled count on Class Schedule cell', () => {
    expect(formatMakeupNeededLabel(0)).toBeNull();
    expect(formatMakeupNeededLabel(1)).toBe('1 make-up class pending to be scheduled');
    expect(formatMakeupNeededLabel(2)).toBe('2 make-up classes pending to be scheduled');

    const summary = getCreditBookingSummary([], 'STU_REH', 10, Date.parse('2026-12-23T09:00:00+05:30'), 1);
    expect(summary.pendingMakeupCount).toBe(1);
    expect(summary.unbookedNoShowCredits).toBe(1);
    expect(summary.noShowNote).toBe('1 make-up class pending to be scheduled');

    const stuHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'STU_REH', student_name: 'Rehaan', status: 'ACTIVE', pending_makeups_count: 1 }}
          isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 100, totalConsumed: 80, packages: [] }}
          bookingSummary={summary}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(stuHtml).toContain('1 make-up class pending to be scheduled');

    const schedHtml = renderToStaticMarkup(
      <ClassBalanceCell consumed={80} purchased={100} bookingSummary={summary} variant="upcoming" />
    );
    expect(schedHtml).toContain('20/100');
    expect(schedHtml).toContain('0 classes scheduled');
  });
});

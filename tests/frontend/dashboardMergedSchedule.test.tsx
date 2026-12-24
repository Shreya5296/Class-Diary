import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { ExternalEventPopup } from '../../src/domains/calendar/ExternalEventPopup';
import {
  buildMergedScheduleItems,
  findNowDividerIndex,
  formatExternalDuration,
  formatScheduleCountLabel,
} from '../../src/domains/dashboard/mergedSchedule';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { ExternalCalendarEvent } from '../../src/domains/externalCalendar/externalCalendarTypes';

const TODAY_KEY = '2026-12-23';

function makeSession(overrides: Partial<ClassSession>): ClassSession {
  return {
    session_id: 's1',
    student_id: 'stu_1',
    student_name: 'Internal Student',
    schedule_date: TODAY_KEY,
    schedule_time: '10:00',
    start_time: '10:00',
    duration_minutes: 60,
    status: 'SCHEDULED',
    session_status: 'SCHEDULED',
    attendance_status: 'NOT_MARKED',
    meeting_url: 'https://meet.google.com/abc-defg-hij',
    ...overrides,
  };
}

function makeExtEvent(overrides: Partial<ExternalCalendarEvent>): ExternalCalendarEvent {
  return {
    calendar_id: 'ext_bambinos',
    calendar_name: 'Bambinos',
    colour_key: 'purple',
    uid: 'uid_1',
    summary: 'Zaeemah',
    description: '',
    date_key: TODAY_KEY,
    start_time: '09:30',
    end_time: '10:15',
    start_utc: '2026-12-23T04:00:00.000Z',
    end_utc: '2026-12-23T04:45:00.000Z',
    duration_minutes: 45,
    all_day: 0,
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T06:00:00.000Z')); // 11:30 AM IST
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Dashboard Merged Schedule', () => {
  it('interleaves internal classes and external events strictly by start time ascending and keeps finished items in place', () => {
    const sessions: ClassSession[] = [
      makeSession({ session_id: 's_late', student_name: 'Kabir', schedule_time: '17:00', start_time: '17:00' }),
      makeSession({
        session_id: 's_done', student_name: 'Diya', schedule_time: '09:00', start_time: '09:00',
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
      }),
      makeSession({ session_id: 's_mid', student_name: 'Aarav', schedule_time: '14:00', start_time: '14:00' }),
    ];
    const externalEvents: ExternalCalendarEvent[] = [
      makeExtEvent({ uid: 'e_1', summary: 'Zaeemah', start_time: '11:00', end_time: '11:45', duration_minutes: 45 }),
      makeExtEvent({ uid: 'e_2', summary: 'Maya Ext', start_time: '15:30', end_time: '16:30', duration_minutes: 60 }),
      makeExtEvent({ uid: 'e_other_day', summary: 'Tomorrow Ext', date_key: '2026-12-24', start_time: '08:00', end_time: '09:00' }),
    ];

    const merged = buildMergedScheduleItems({
      sessions,
      externalEvents,
      packages: [],
      currentDateKey: TODAY_KEY,
      activeTz: 'Asia/Kolkata',
    });

    expect(merged.map((i) => i.kind)).toEqual(['internal', 'external', 'internal', 'external', 'internal']);
    expect(merged.map((i) => i.startLabel)).toEqual(['9:00 AM', '11:00 AM', '2:00 PM', '3:30 PM', '5:00 PM']);

    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={sessions}
        externalEvents={externalEvents}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );

    const positions = ['Diya', 'Zaeemah', 'Aarav', 'Maya Ext', 'Kabir'].map((name) => html.indexOf(name));
    expect(positions.every((p) => p > -1)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(html).not.toContain('My Classes');
    expect(html).not.toContain('External Classes');
    expect(html).toContain('WEDNESDAY, 23 DECEMBER 2026 · 5 CLASSES, 2 WITH BAMBINOS');
  });

  it('includes both internal and external counts in the header label', () => {
    expect(formatScheduleCountLabel(0)).toBe('0 CLASSES');
    expect(formatScheduleCountLabel(1)).toBe('1 CLASS');
    expect(formatScheduleCountLabel(6)).toBe('6 CLASSES');

    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[makeSession({ session_id: 's1' }), makeSession({ session_id: 's2', start_time: '12:00', schedule_time: '12:00' })]}
        externalEvents={[makeExtEvent({ uid: 'e1' })]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );
    expect(html).toContain('Today&#x27;s Schedule');
    expect(html).toContain('WEDNESDAY, 23 DECEMBER 2026 · 3 CLASSES, 1 WITH BAMBINOS');
  });

  it('renders external rows with Bambinos purple tokens (never pink plum), outlined tag, soft filled duration chip, and zero action buttons', () => {
    expect(formatExternalDuration(45)).toBe('45 min');
    expect(formatExternalDuration(60)).toBe('1 hr');
    expect(formatExternalDuration(90)).toBe('1 hr 30 min');

    const rowCss = fs.readFileSync(path.resolve('src/domains/dashboard/externalScheduleRow.module.css'), 'utf8');
    expect(rowCss).toMatch(/\.externalCard\s*\{[^}]*background:\s*var\(--extcal-purple-bg\);/);
    expect(rowCss).toMatch(/\.externalCard\s*\{[^}]*border:\s*1px solid color-mix\(in srgb, var\(--extcal-purple-border\)/);
    expect(rowCss).toMatch(/\.externalTitle\s*\{[^}]*color:\s*var\(--extcal-purple-text\);/);
    expect(rowCss).toMatch(/\.externalTag\s*\{[^}]*border:\s*1px solid color-mix\(in srgb, var\(--extcal-purple-border\)/);
    expect(rowCss).toMatch(/\.durationChip\s*\{[^}]*border:\s*none;/);
    expect(rowCss).not.toContain('--extcal-plum');

    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[]}
        externalEvents={[makeExtEvent({ colour_key: 'plum', summary: 'Zaeemah', start_time: '15:00', end_time: '15:45', duration_minutes: 45 })]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );

    expect(html).toContain('data-row-kind="external"');
    expect(html).not.toContain('tone_plum');
    expect(html).not.toContain('timeGutter');
    expect(html).not.toContain('scheduleRow');
    expect(html).toContain('Zaeemah');
    expect(html).toContain('Bambinos');
    expect(html).not.toContain('45 min');
    expect(html).not.toContain('durationChip');
    expect(html).toContain('3:00 PM – 3:45 PM');
    expect(html).toContain('role="button"');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('Attended');
    expect(html).not.toContain('Not Attended');
    expect(html).not.toContain('Join Class');

    const popupHtml = renderToStaticMarkup(
      <ExternalEventPopup
        event={makeExtEvent({ summary: 'Zaeemah', start_time: '15:00', end_time: '15:45', duration_minutes: 45 })}
        onClose={() => {}}
      />
    );
    expect(popupHtml).toContain('Zaeemah');
    expect(popupHtml).toContain('23/12/2026');
    expect(popupHtml).toContain('3:00 PM – 3:45 PM');
    expect(popupHtml).toContain('45 min');
    expect(popupHtml).toContain('Bambinos');
    expect(popupHtml).toContain('Open in Bambinos');
    expect(popupHtml).toContain('Close');
  });

  it('renders attendance status only once (the badge) on completed internal rows and sizes schedule card to content', () => {
    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[
          makeSession({ session_id: 's_att', student_name: 'Diya', start_time: '09:00', schedule_time: '09:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' }),
          makeSession({ session_id: 's_miss', student_name: 'Kabir', start_time: '11:00', schedule_time: '11:00', status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'NO_SHOW' }),
        ]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );
    expect(html.match(/>Attended</g)?.length).toBe(1);
    expect(html.match(/>Not Attended</g)?.length).toBe(1);

    const sectionCss = fs.readFileSync(path.resolve('src/domains/dashboard/todayClassesSection.module.css'), 'utf8');
    expect(sectionCss).toMatch(/\.sectionCard\s*\{[^}]*height:\s*fit-content;/);
    const pageCss = fs.readFileSync(path.resolve('src/domains/dashboard/dashboardPage.module.css'), 'utf8');
    expect(pageCss).toMatch(/\.scheduleArea\s*\{[^}]*align-self:\s*start;/);
  });

  it('places the NOW divider between the last started item and the next one, and omits it when nothing is on both sides', () => {
    const items = buildMergedScheduleItems({
      sessions: [
        makeSession({ session_id: 's1', student_name: 'Morning', start_time: '09:00', schedule_time: '09:00' }),
        makeSession({ session_id: 's2', student_name: 'Afternoon', start_time: '15:00', schedule_time: '15:00' }),
      ],
      externalEvents: [
        makeExtEvent({ uid: 'e1', summary: 'Midday Ext', start_time: '12:00', end_time: '12:45' }),
      ],
      packages: [],
      currentDateKey: TODAY_KEY,
      activeTz: 'Asia/Kolkata',
    });

    expect(findNowDividerIndex(items, 8 * 60)).toBeNull();
    expect(findNowDividerIndex(items, 13 * 60)).toBe(1);
    expect(findNowDividerIndex(items, 18 * 60)).toBeNull();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T07:30:00.000Z')); // 1:00 PM IST
    const midHtml = renderToStaticMarkup(
      <TodayClassesSection
        classes={[
          makeSession({ session_id: 's1', student_name: 'Morning', start_time: '09:00', schedule_time: '09:00' }),
          makeSession({ session_id: 's2', student_name: 'Afternoon', start_time: '15:00', schedule_time: '15:00' }),
        ]}
        externalEvents={[makeExtEvent({ uid: 'e1', summary: 'Midday Ext', start_time: '12:00', end_time: '12:45' })]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );
    expect(midHtml).toContain('data-testid="now-divider"');
    expect(midHtml).toContain('NOW · 1:00 PM');
    const middayIdx = midHtml.indexOf('Midday Ext');
    const nowIdx = midHtml.indexOf('data-testid="now-divider"');
    const afternoonIdx = midHtml.indexOf('Afternoon');
    expect(middayIdx).toBeLessThan(nowIdx);
    expect(nowIdx).toBeLessThan(afternoonIdx);

    vi.setSystemTime(new Date('2026-12-23T02:00:00.000Z')); // 7:30 AM IST (all future)
    const earlyHtml = renderToStaticMarkup(
      <TodayClassesSection
        classes={[makeSession({ session_id: 's1', start_time: '09:00', schedule_time: '09:00' })]}
        externalEvents={[makeExtEvent({ uid: 'e1', start_time: '12:00', end_time: '12:45' })]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );
    expect(earlyHtml).not.toContain('data-testid="now-divider"');
  });

  it('renders internal and external rows together with no separate external loading banner', () => {
    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[makeSession({ session_id: 's1', student_name: 'Riya', start_time: '16:00', schedule_time: '16:00' })]}
        externalEvents={[makeExtEvent({ uid: 'e1', summary: 'Zaeemah', start_time: '11:00', end_time: '11:45' })]}
        selectedDateKey={TODAY_KEY}
        activeTz="Asia/Kolkata"
      />
    );
    expect(html).toContain('Riya');
    expect(html).toContain('Zaeemah');
    expect(html).not.toContain('Loading external classes...');
    expect(html).not.toContain('No classes scheduled for today.');
  });

  it('orders Attention before the full-height month calendar in the right column', () => {
    const pageTsx = fs.readFileSync(path.resolve('src/domains/dashboard/DashboardPage.tsx'), 'utf8');
    const rightStart = pageTsx.indexOf('styles.rightColumn');
    const attentionIdx = pageTsx.indexOf('<ThingsThatNeedAttention', rightStart);
    const calendarIdx = pageTsx.indexOf('<DashboardMiniCalendar', rightStart);
    expect(rightStart).toBeGreaterThan(-1);
    expect(attentionIdx).toBeGreaterThan(rightStart);
    expect(calendarIdx).toBeGreaterThan(attentionIdx);

    const calCss = fs.readFileSync(path.resolve('src/domains/dashboard/dashboardMiniCalendar.module.css'), 'utf8');
    expect(calCss).toContain('flex: 1;');
    expect(calCss).not.toContain('height: fit-content;');
  });
});

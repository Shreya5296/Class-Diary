import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { DayColumnData, CalendarEventItem } from '../../src/domains/calendar/calendarTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { toInputDateFormat } from '../../src/lib/dateFormat';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';

describe('v118 Fix Round', () => {
  it('Item 1: never double-counts not-attended classes against pending_makeups_count; matches Rehaan=3, Viwaan=4, Krishnavi=none', () => {
    const nowMs = Date.parse('2026-12-23T09:00:00+05:30');
    const mkNoShow = (id: string, sid: string): ClassSession => ({
      session_id: id, student_id: sid, schedule_date: '2026-12-10', schedule_time: '18:30',
      start_time: '18:30', status: 'COMPLETED', session_status: 'COMPLETED',
      attendance_status: 'NO_SHOW', deduct_class: false,
    });
    const mkUpcoming = (count: number, sid: string): ClassSession[] =>
      Array.from({ length: count }, (_, i) => ({
        session_id: `${sid}_u_${i}`, student_id: sid, schedule_date: '2099-01-10',
        schedule_time: '18:30', status: 'SCHEDULED', session_status: 'SCHEDULED',
      }));

    // Rehaan: 3 not attended, 41 remaining, 38 upcoming scheduled, pending_makeups_count=1 -> 3 (not 4)
    const rehaanSessions = [mkNoShow('r1', 'REH'), mkNoShow('r2', 'REH'), mkNoShow('r3', 'REH'), ...mkUpcoming(38, 'REH')];
    const rehaan = getCreditBookingSummary(rehaanSessions, 'REH', 41, nowMs, 1);
    expect(rehaan.unbookedNoShowCredits).toBe(3);
    expect(rehaan.noShowNote).toContain('3 make-up classes pending to be scheduled');

    const rehaanHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'REH', student_name: 'Rehaan', status: 'ACTIVE', pending_makeups_count: 1 }}
          isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 188, totalConsumed: 147, packages: [] }}
          bookingSummary={rehaan} financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(rehaanHtml).toContain('41/188');
    expect(rehaanHtml).toContain('3 make-up classes pending to be scheduled');
    expect(rehaanHtml).not.toContain('4 make-up classes pending to be scheduled');

    // Viwaan: 4 not attended, 42 remaining, 38 upcoming scheduled, pending_makeups_count=1 -> 4 (not 5)
    const viwaanSessions = [mkNoShow('v1', 'VIW'), mkNoShow('v2', 'VIW'), mkNoShow('v3', 'VIW'), mkNoShow('v4', 'VIW'), ...mkUpcoming(38, 'VIW')];
    const viwaan = getCreditBookingSummary(viwaanSessions, 'VIW', 42, nowMs, 1);
    expect(viwaan.unbookedNoShowCredits).toBe(4);
    expect(viwaan.noShowNote).toContain('4 make-up classes pending to be scheduled');

    // Krishnavi: 3/30 remaining, 3 upcoming scheduled, 0 not attended, 0 pending -> no line
    const krishnavi = getCreditBookingSummary(mkUpcoming(3, 'KRI'), 'KRI', 3, nowMs, 0);
    expect(krishnavi.unbookedNoShowCredits).toBe(0);
    expect(krishnavi.noShowNote).toBeNull();
    const kriHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={{ student_id: 'KRI', student_name: 'Krishnavi', status: 'ACTIVE' }}
          isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 30, totalConsumed: 27, packages: [] }}
          bookingSummary={krishnavi} financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(kriHtml).toContain('3/30');
    expect(kriHtml).not.toContain('make-up');
  });

  it('Item 2: Class Schedule DATE column fits full date at laptop width on both tabs summing to 100%', () => {
    const baseSum = Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, false), 10), 0);
    const selSum = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10) + Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, true), 10), 0);
    expect(baseSum).toBe(100);
    expect(selSum).toBe(100);
    expect(parseInt(CLASS_TABLE_COLUMNS.date.width, 10)).toBeGreaterThanOrEqual(16);
    expect(parseInt(CLASS_TABLE_COLUMNS.date.minWidth, 10)).toBeGreaterThanOrEqual(150);

    // At 960px table width with 0.625rem (10px) left/right padding -> inner width >= 133px (fits 125px full date)
    const innerWidthAt960 = (960 * parseInt(CLASS_TABLE_COLUMNS.date.width, 10)) / 100 - 20;
    expect(innerWidthAt960).toBeGreaterThanOrEqual(125);

    const sess: ClassSession = { session_id: 'd1', student_id: 'S1', schedule_date: '2026-12-23', schedule_time: '17:00', status: 'SCHEDULED' };
    const cols = buildClassScheduleColumns({
      activeTab: 'upcoming', getStudentConsumedClasses: () => ({ consumed: 2, purchased: 24 }), handleUpdateStatus: async () => {},
    });
    const dateHtml = renderToStaticMarkup(<>{cols[1].render?.(sess)}</>);
    expect(dateHtml).toContain('Wed, 23 Dec 2026');
    expect(dateHtml).toContain('title="Wed, 23 Dec 2026"');

    const schedCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(schedCss).toMatch(/\.scheduleTable\s+table\s+td\s*\{[^}]*padding:\s*0\.8125rem\s+0\.625rem;/);
  });

  it('Item 3: today compact Week card stacks time under student name while keeping Join chip unchanged', () => {
    const todayKey = '2026-12-23';
    const mkEvt = (overrides: Partial<CalendarEventItem>): CalendarEventItem => ({
      id: 'c1', studentId: 'S1', studentName: 'Sidhant', topic: 'Math', subject: 'Math',
      startIso: `${todayKey}T14:30:00+05:30`, endIso: `${todayKey}T15:00:00+05:30`,
      startTime12: '2:30 PM', endTime12: '3:00 PM', timeRange12: '2:30 PM – 3:00 PM',
      durationMinutes: 30, startHour: 14, startMinute: 30, dateKey: todayKey,
      isRecurring: false, status: 'SCHEDULED', canJoin: true, meetingUrl: 'https://meet.google.com/abc-defg-hij',
      ...overrides,
    });
    const cols: DayColumnData[] = [
      { dateKey: '2026-12-22', dayName: 'Tue', dayNumber: '22', isToday: false, events: [mkEvt({ id: 'p', dateKey: '2026-12-22', canJoin: false })] },
      { dateKey: todayKey, dayName: 'Wed', dayNumber: '23', isToday: true, events: [mkEvt({ id: 't' })] },
    ];
    const html = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={cols} todayKey={todayKey} />);
    expect(html).toContain('Sidhant');
    expect(html).toContain('2:30 PM');
    expect(html).toContain('Join Class ↗');
    // Today compact card applies stacked layout; past compact card does not
    expect(html.match(/compactInfoStacked/g) || []).toHaveLength(1);

    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/weeklyTimeGrid.module.css'), 'utf8');
    expect(css).toMatch(/\.compactInfoStacked\s*\{[^}]*flex-direction:\s*column;/);
    expect(css).toMatch(/\.joinBtnCompact\s*\{[^}]*padding:\s*1px 5px;[^}]*font-size:\s*9px;/);
  });

  it('Item 4 (v120): Dashboard rows render compactly in two rows — name+time on row 1, LAST CLASS strip+Join on row 2', () => {
    const rowCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/dashboard/todayClassesSection.module.css'), 'utf8');
    const actCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/dashboard/todayClassActions.module.css'), 'utf8');

    expect(rowCss).toMatch(/\.imminentBanner\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    expect(rowCss).toMatch(/\.otherClassRow\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    expect(rowCss).toMatch(/\.rowTop\s*\{[^}]*display:\s*flex;[^}]*justify-content:\s*space-between;/);
    expect(rowCss).toMatch(/\.imminentMeta\s*\{[^}]*white-space:\s*nowrap;[^}]*margin-left:\s*auto;/);
    expect(rowCss).toMatch(/\.otherClassMeta\s*\{[^}]*white-space:\s*nowrap;[^}]*margin-left:\s*auto;/);
    expect(rowCss).toMatch(/\.rowBottom\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;[^}]*align-items:\s*flex-end;/);
    expect(rowCss).toMatch(/\.lastClassBlock\s*\{[^}]*margin-top:\s*0;/);
    expect(rowCss).toMatch(/@container\s*\(max-width:\s*559px\)\s*\{[^}]*\.rowTop\s*\{[^}]*flex-wrap:\s*wrap;/);
    expect(actCss).toMatch(/\.btnJoinPrimary\s*\{[^}]*min-width:\s*112px;/);

    const todayKey = toInputDateFormat(new Date(), 'Asia/Kolkata');
    const mk = (id: string, name: string, time: string): ClassSession => ({
      session_id: id, student_id: id, student_name: name, schedule_date: todayKey,
      schedule_time: time, start_time: time, duration_minutes: 60, status: 'SCHEDULED',
      session_status: 'SCHEDULED', meeting_url: 'https://meet.google.com/abc-defg-hij',
    });
    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[mk('S1', 'Sidhant', '23:00'), mk('S2', 'Rehaan', '23:30'), mk('S3', 'Viwaan', '23:45')]}
        lastAttendedNotes={{ S1: 'Note 1', S2: 'Note 2', S3: 'Note 3' }}
        selectedDateKey={todayKey} activeTz="Asia/Kolkata"
      />
    );
    expect(html.match(/rowTop/g) || []).toHaveLength(3);
    expect(html.match(/rowBottom/g) || []).toHaveLength(3);
    expect(html).not.toContain('rowText');
    // Name and time share rowTop; LAST CLASS strip and Join button share rowBottom
    const firstRowTop = html.slice(html.indexOf('rowTop'), html.indexOf('rowBottom'));
    expect(firstRowTop).toContain('Sidhant');
    expect(firstRowTop).toContain('11:00 PM');
    expect(firstRowTop).not.toContain('LAST CLASS');
    const firstRowBottomEnd = html.indexOf('rowTop', html.indexOf('rowBottom'));
    const firstRowBottom = html.slice(html.indexOf('rowBottom'), firstRowBottomEnd);
    expect(firstRowBottom).toContain('LAST CLASS');
    expect(firstRowBottom).toContain('Join Class');
  });
});

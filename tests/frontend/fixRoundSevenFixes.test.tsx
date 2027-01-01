import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { ActualEarningsCard } from '../../src/domains/finances/ActualEarningsCard';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { getAvailableEarningsMonthRange } from '../../src/domains/finances/actualEarnings';
import { getUpcomingClassPreviews } from '../../src/domains/dashboard/upcomingPreview';
import { isScheduleReady } from '../../src/domains/dashboard/useDashboardData';
import { deriveLevelAndGradeMeta } from '../../src/domains/library/libraryGradeFilter';

describe('Seven-fix round verification', () => {
  it('Fix 1: TodayClassesSection renders Refresh in titleRow and single-line sync message', () => {
    const html = renderToStaticMarkup(
      <TodayClassesSection
        classes={[]}
        selectedDateKey="2026-12-31"
        externalStale
        externalLastSyncedAt="2026-12-31T00:00:00Z"
        onRefresh={async () => {}}
      />
    );
    expect(html).toContain('titleRow');
    expect(html).toContain('Refresh');
    expect(html).toContain('externalSyncMsg');
  });

  it('Fix 3: MonthCalendarView renders all events without +N more truncation and allows cells to grow', () => {
    const sessions = [1, 2, 3, 4, 5].map((i) => ({
      session_id: `s_${i}`,
      student_id: `stu_${i}`,
      schedule_date: '2026-12-10',
      schedule_time: `1${i}:00`,
      session_status: 'SCHEDULED' as const,
    }));
    const html = renderToStaticMarkup(
      <MonthCalendarView
        yearMonthStr="2026-12"
        sessions={sessions as any}
        students={[]}
        onSelectDate={() => {}}
      />
    );
    expect(html).not.toContain('+2 more');
    for (let i = 1; i <= 5; i++) expect(html).toContain(`stu_${i}`);
    const calCss = fs.readFileSync(path.resolve('src/domains/calendar/calendarViews.module.css'), 'utf8');
    expect(calCss).toContain('minmax(126px, auto)');
  });

  it('Fix 4: ActualEarningsCard removes caption, stacks amount above month label, has eye toggle defaulting to hidden and 32px steppers', () => {
    const html = renderToStaticMarkup(<ActualEarningsCard classes={[]} packages={[]} payments={[]} />);
    expect(html).not.toContain('From classes attended');
    expect(html).toContain('bottomGroup');
    expect(html).toContain('dateRange');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Show actual earnings');
    const css = fs.readFileSync(path.resolve('src/domains/finances/actualEarningsCard.module.css'), 'utf8');
    expect(css).toContain('width: 32px;');
    expect(css).toContain('height: 32px;');
    expect(css).toContain('var(--btn-disabled-bg)');
  });

  it('Fix 5: StudentExpandedDetails renders Received Total foreign and INR amounts on one line container', () => {
    const html = renderToStaticMarkup(
      <StudentExpandedDetails
        student={{ student_id: 'stu_1', student_name: 'Alice', status: 'ACTIVE' } as any}
        balance={{ totalPurchased: 4, totalConsumed: 1, packages: [] }}
        financials={{
          currency: 'GBP',
          totalInvoiced: 200,
          totalPaid: 150,
          inInr: 19000,
          outstanding: 50,
          hasOverdueDueDate: false,
        }}
        onEditStudent={() => {}}
        onSelectStudent={() => {}}
      />
    );
    expect(html).toContain('receivedTotalRow');
    expect(html).toContain('Received Total (GBP):');
    expect(html).toContain('£150');
    expect(html).toContain('≈ ₹19,000');
  });

  it('Fix 6 & 7: Finances uses font-weight tokens and Library controlsBar has horizontal padding', () => {
    const tokensCss = fs.readFileSync(path.resolve('src/styles/tokens.css'), 'utf8');
    expect(tokensCss).toContain('--font-weight-regular: 400;');
    expect(tokensCss).toContain('--font-weight-semibold: 600;');
    expect(tokensCss).toContain('--font-weight-bold: 700;');

    const finCss = fs.readFileSync(path.resolve('src/domains/finances/financesPage.module.css'), 'utf8');
    expect(finCss).toContain('var(--font-weight-medium)');
    expect(finCss).toContain('var(--font-weight-semibold)');

    const libCss = fs.readFileSync(path.resolve('src/domains/library/libraryPage.module.css'), 'utf8');
    expect(libCss).toMatch(/\.controlsBar\s*\{[^}]*padding:\s*0;/);
  });

  it('Fix 7, 10, 12: Grade filter excludes course names, Actual Earnings bounds months, and upcoming previews are deterministic', () => {
    const meta = deriveLevelAndGradeMeta(
      ['Level', 'Grade', 'Course'],
      [
        ['Junior', 'Grade 2', 'Math'],
        ['Kids', 'KG', 'Math'],
        ['Kids', 'Young Communication L0', 'Math'],
        ['Senior', 'Young Readers Advanced', 'Math'],
      ],
      { index: 0, label: 'Level' },
      ['Junior', 'Kids', 'Senior']
    );
    expect(meta.levelOptions).toEqual(['Junior', 'Kids', 'Senior']);
    expect(meta.strictGradeOptions).toEqual(['KG', 'Grade 2']);
    expect(meta.hasUnassignedGrade).toBe(false);

    const range = getAvailableEarningsMonthRange([
      { session_id: '1', student_id: 's1', schedule_date: '2026-08-10', session_status: 'COMPLETED', attendance_status: 'Attended' },
      { session_id: '2', student_id: 's1', schedule_date: '2026-12-05', session_status: 'COMPLETED', attendance_status: 'Attended' },
      { session_id: '3', student_id: 's1', schedule_date: '2027-02-01', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' },
    ] as any, '2027-01');
    expect(range).toEqual({ minMonth: '2026-08', maxMonth: '2027-01' });
    expect(getAvailableEarningsMonthRange([], '2027-01')).toEqual({ minMonth: '2027-01', maxMonth: '2027-01' });

    expect(isScheduleReady({ data: { classes: [] }, dashboardFresh: false })).toBe(false);
    expect(isScheduleReady({ data: { classes: [] }, dashboardFresh: true })).toBe(true);

    const p1 = getUpcomingClassPreviews({
      afterDateKey: '2026-12-31',
      allClasses: [{ session_id: 'a', student_id: 's1', student_name: 'Saieesh', schedule_date: '2027-01-01', schedule_time: '16:00', session_status: 'SCHEDULED' }] as any,
      externalEvents: [{ calendar_id: 'c1', uid: 'u1', date_key: '2027-01-01', start_time: '16:00', end_time: '17:00', all_day: false, summary: 'Ayaan', calendar_name: 'Bambinos' }] as any,
    });
    const p2 = getUpcomingClassPreviews({
      afterDateKey: '2026-12-31',
      allClasses: [{ session_id: 'a', student_id: 's1', student_name: 'Saieesh', schedule_date: '2027-01-01', schedule_time: '16:00', session_status: 'SCHEDULED' }] as any,
      externalEvents: [{ calendar_id: 'c1', uid: 'u1', date_key: '2027-01-01', start_time: '16:00', end_time: '17:00', all_day: false, summary: 'Ayaan', calendar_name: 'Bambinos' }] as any,
    });
    expect(p1).toEqual(p2);
    expect(p1[0].label).toContain('Ayaan');
    expect(p1[1].label).toContain('Saieesh');
  });
});

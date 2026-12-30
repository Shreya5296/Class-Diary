import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { ActualEarningsCard } from '../../src/domains/finances/ActualEarningsCard';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';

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

  it('Fix 3: MonthCalendarView +N more button has accessible name with count and date and focus-visible style', () => {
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
    expect(html).toContain('+2 more');
    expect(html).toContain('aria-label="View 2 more events on 10/12/2026"');
    const calCss = fs.readFileSync(path.resolve('src/domains/calendar/calendarViews.module.css'), 'utf8');
    expect(calCss).toContain('.moreEventsBtn:focus-visible');
  });

  it('Fix 4: ActualEarningsCard removes caption & date range, has eye toggle with aria-pressed and 32px steppers', () => {
    const html = renderToStaticMarkup(<ActualEarningsCard classes={[]} packages={[]} payments={[]} />);
    expect(html).not.toContain('From classes attended');
    expect(html).not.toContain('dateRange');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('Hide actual earnings');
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
    expect(finCss).toContain('var(--font-weight-regular)');
    expect(finCss).toContain('var(--font-weight-semibold)');

    const libCss = fs.readFileSync(path.resolve('src/domains/library/libraryPage.module.css'), 'utf8');
    expect(libCss).toContain('padding: var(--space-2) var(--space-4);');
  });
});

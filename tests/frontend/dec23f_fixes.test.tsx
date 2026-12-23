import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { WeeklyTimeGrid } from '../../src/domains/calendar/WeeklyTimeGrid';
import { DayColumnData, CalendarEventItem } from '../../src/domains/calendar/calendarTypes';
import { StudentList } from '../../src/domains/students/StudentList';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';
import { formatClassBalance, formatMakeupNeededLabel } from '../../src/domains/students/classBalanceFormatter';
import { CLASS_TABLE_COLUMNS, getClassColumnWidth, CLASS_SELECT_COLUMN_WIDTH } from '../../src/domains/classes/classTableLayout';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassScheduleMobileList } from '../../src/domains/classes/ClassScheduleMobileList';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { calculateStudentPerClassRate } from '../../src/domains/finances/packageRateCalculator';
import { buildStudentFinancialRecords } from '../../src/domains/finances/studentBalanceCalculator';
import { getPackagePerClassRate, getPackageTotalClasses } from '../../src/domains/packages/packagePlanCalculations';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import { RenewalCurrentSummaryStep } from '../../src/domains/packages/RenewalCurrentSummaryStep';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';

describe('Dec 23f Fix Round (Items 1–6)', () => {
  it('Item 1: Dashboard Join Class action row anchors to bottom-right on desktop and stacked phone layouts', () => {
    const rowCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/dashboard/todayClassesSection.module.css'), 'utf8');
    const actCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/dashboard/todayClassActions.module.css'), 'utf8');

    expect(rowCss).toMatch(/\.imminentBanner\s*\{[^}]*align-items:\s*flex-end;/);
    expect(rowCss).toMatch(/\.otherClassRow\s*\{[^}]*align-items:\s*flex-end;/);
    expect(rowCss).toMatch(/@container\s*\(max-width:\s*559px\)\s*\{[^}]*\.imminentBanner,\s*\.otherClassRow\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;[^}]*align-items:\s*flex-end;/);

    expect(actCss).toMatch(/\.actionsRow\s*\{[^}]*align-items:\s*flex-end;/);
    expect(actCss).toMatch(/\.wrapper\s*\{[^}]*align-items:\s*flex-end;[^}]*justify-self:\s*end;[^}]*align-self:\s*flex-end;/);
    expect(actCss).toMatch(/@container\s*\(max-width:\s*559px\)\s*\{[\s\S]*?\.wrapper\s*\{[^}]*justify-self:\s*end;[^}]*align-items:\s*flex-end;[^}]*align-self:\s*flex-end;/);
    expect(actCss).toMatch(/@container\s*\(max-width:\s*559px\)\s*\{[\s\S]*?\.actionsRow\s*\{[^}]*justify-content:\s*flex-end;/);
  });

  it('Item 2: WeeklyTimeGrid renders shared Join control on compact (<=30 min) today cards only, never past/future', () => {
    const todayKey = '2026-12-23';
    const makeEvt = (overrides: Partial<CalendarEventItem>): CalendarEventItem => ({
      id: 'e1', studentId: 'S1', studentName: 'Riya Sharma', topic: 'Math', subject: 'Math',
      startIso: `${todayKey}T17:00:00+05:30`, endIso: `${todayKey}T17:30:00+05:30`,
      startTime12: '5:00 PM', endTime12: '5:30 PM', timeRange12: '5:00 PM – 5:30 PM',
      durationMinutes: 30, startHour: 17, startMinute: 0, dateKey: todayKey,
      isRecurring: false, status: 'SCHEDULED', canJoin: true, meetingUrl: 'https://meet.google.com/abc-defg-hij',
      ...overrides,
    });

    const cols: DayColumnData[] = [
      { dateKey: '2026-12-22', dayName: 'Tue', dayNumber: '22', isToday: false, events: [makeEvt({ id: 'past', dateKey: '2026-12-22', startIso: '2026-12-22T17:00:00+05:30', canJoin: false })] },
      {
        dateKey: todayKey, dayName: 'Wed', dayNumber: '23', isToday: true,
        events: [
          makeEvt({ id: 'compact-link' }),
          makeEvt({ id: 'compact-nolink', startHour: 18, canJoin: false, meetingUrl: '' }),
          makeEvt({ id: 'compact-done', startHour: 19, status: 'COMPLETED', attendanceStatus: 'PRESENT', canJoin: false }),
        ],
      },
      { dateKey: '2026-12-24', dayName: 'Thu', dayNumber: '24', isToday: false, events: [makeEvt({ id: 'future', dateKey: '2026-12-24', startIso: '2026-12-24T17:00:00+05:30', canJoin: false })] },
    ];

    const html = renderToStaticMarkup(<WeeklyTimeGrid dayColumns={cols} todayKey={todayKey} />);
    expect(html).toContain('href="https://meet.google.com/abc-defg-hij"');
    expect(html).toContain('Join Class ↗');
    // Disabled button for today's compact class with no link
    expect(html).toContain('title="No meeting link"');
    // Exactly 2 Join controls total (compact with link + compact without link); none for past, future, or completed
    const joinMatches = html.match(/Join Class/g) || [];
    expect(joinMatches).toHaveLength(2);

    const gridCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/calendar/weeklyTimeGrid.module.css'), 'utf8');
    expect(gridCss).toMatch(/\.compactInfo\s*\{[^}]*min-width:\s*0;[^}]*flex:\s*1 1 0;[^}]*overflow:\s*hidden;/);
    expect(gridCss).toMatch(/\.joinBtnCompact\s*\{[^}]*flex-shrink:\s*0;/);
  });

  it('Item 3 & Item 4: Students page uses single-line headers, remaining/total format, and updated make-up wording across all tabs', () => {
    expect(Object.keys(STUDENT_TABLE_COLUMNS)).toEqual([
      'student', 'subject', 'schedule', 'classesConsumed', 'classesRemaining', 'meetingLink',
    ]);
    const totalPct = Object.values(STUDENT_TABLE_COLUMNS).reduce((s, c) => s + parseInt(c.width, 10), 0);
    expect(totalPct).toBe(100);
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');

    const stuCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentsPage.module.css'), 'utf8');
    expect(stuCss).toMatch(/\.tableHead\s+\.headerCell\s*\{[^}]*white-space:\s*nowrap;/);

    expect(formatClassBalance(3, 30)).toBe('3/30');
    expect(formatMakeupNeededLabel(0)).toBeNull();
    expect(formatMakeupNeededLabel(1)).toBe('1 make-up class pending to be scheduled');
    expect(formatMakeupNeededLabel(4)).toBe('4 make-up classes pending to be scheduled');

    const stu = { student_id: 'S1', student_name: 'AaravLongName Student', subject: 'Math, Physics', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/abc-defg-hij' };
    for (const tab of ['ACTIVE', 'INACTIVE', 'ALL'] as const) {
      const targetStu = tab === 'INACTIVE' ? { ...stu, status: 'INACTIVE' } : stu;
      const summary = getCreditBookingSummary([], 'S1', tab === 'INACTIVE' ? 0 : 41, Date.now(), 4);
      const html = renderToStaticMarkup(
        <AuthProvider>
          <StudentList
            students={[targetStu]} activeTab={tab} onSelectStudent={() => {}} onEditStudent={() => {}}
            aggregates={{
              loading: false, refetch: async () => {},
              getStudentBalance: () => ({ totalPurchased: 188, totalConsumed: tab === 'INACTIVE' ? 188 : 147, packages: [] }),
              getStudentBookingSummary: () => summary,
              getStudentLastCompletedDate: () => null,
              getStudentSchedule: () => [{ day_of_week: 'MONDAY', start_time: '18:00', end_time: '19:00' }],
              getStudentFinancials: () => ({ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }),
            } as any}
          />
        </AuthProvider>
      );
      expect(html).toContain('Classes Consumed');
      expect(html).toContain('Classes Remaining');
      expect(html).toContain(tab === 'INACTIVE' ? '0/188' : '41/188');
      if (tab === 'INACTIVE') {
        expect(html).not.toContain('make-up');
      } else {
        expect(html).toContain('4 make-up classes pending to be scheduled');
      }
    }
  });

  it('Item 5: Class Schedule uses one-line headers, remaining/total, and bookedCount scheduled sub-line on Past, Upcoming, and mobile', () => {
    const baseSum = Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, false), 10), 0);
    const selSum = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10) + Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, true), 10), 0);
    expect(baseSum).toBe(100);
    expect(selSum).toBe(100);

    const schedCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(schedCss).toMatch(/\.headerNoWrap\s*\{[^}]*white-space:\s*nowrap;/);

    const futureSessions: ClassSession[] = Array.from({ length: 38 }, (_, i) => ({
      session_id: `fs_${i}`, student_id: 'S1', student_name: 'Riya',
      schedule_date: '2099-01-10', schedule_time: '17:00', status: 'SCHEDULED', session_status: 'SCHEDULED',
    }));
    const summary = getCreditBookingSummary(futureSessions, 'S1', 22, Date.parse('2026-12-23T09:00:00+05:30'), 0);
    expect(summary.bookedCount).toBe(38);

    const sess = futureSessions[0];
    for (const tab of ['upcoming', 'past'] as const) {
      const cols = buildClassScheduleColumns({
        activeTab: tab,
        getStudentConsumedClasses: () => ({ consumed: 2, purchased: 24 }),
        getStudentBookingSummary: () => summary,
        handleUpdateStatus: async () => {},
      });
      expect(cols.every((c) => Boolean(c.headerClassName))).toBe(true);
      expect(renderToStaticMarkup(<>{cols[2].render?.(sess)}</>)).toContain('2/24');
      const remHtml = renderToStaticMarkup(<>{cols[3].render?.(sess)}</>);
      expect(remHtml).toContain('22/24');
      expect(remHtml).toContain('38 classes scheduled');
      expect(remHtml).not.toContain('credits left');

      const mobileHtml = renderToStaticMarkup(
        <ClassScheduleMobileList
          sessions={[sess]} activeTab={tab}
          getStudentConsumedClasses={() => ({ consumed: 2, purchased: 24 })}
          getStudentBookingSummary={() => summary}
          handleUpdateStatus={async () => {}}
        />
      );
      expect(mobileHtml).toContain('2/24');
      expect(mobileHtml).toContain('22/24');
      expect(mobileHtml).toContain('38 classes scheduled');
      expect(mobileHtml).not.toContain('credits left');
    }
  });

  it('Item 6: Renewal wizard and Finances share getPackagePerClassRate with sessions so Rehaan resolves to 532 (188 classes), not 529 (189)', () => {
    const pkg: Package = {
      package_id: 'PKG_REHAAN', student_id: 'STU_REHAAN', student_name: 'Rehaan',
      package_name: 'Yearly Plan', plan_type: 'Yearly', currency: 'INR',
      package_price: 100000, classes_purchased: 189, total_classes: 189, // stale stored count 1 higher than 188 pattern occurrences
      start_date: '2026-04-06', end_date: '2027-02-28',
      class_duration: 60, class_schedule: 'Mon - 6:30 PM, Tue - 6:30 PM, Wed - 6:30 PM, Fri - 6:30 PM',
      status: 'ACTIVE',
    };
    // Actual sessions: 147 completed + 41 scheduled = 188 (no extra class beyond pattern)
    const sessions: ClassSession[] = Array.from({ length: 188 }, (_, i) => ({
      session_id: `r_${i}`, student_id: 'STU_REHAAN', package_id: 'PKG_REHAAN',
      schedule_date: '2026-05-01', schedule_time: '18:30', duration_minutes: 60,
      status: i < 147 ? 'COMPLETED' : 'SCHEDULED',
      session_status: i < 147 ? 'COMPLETED' : 'SCHEDULED',
      attendance_status: i < 147 ? 'PRESENT' : 'NOT_MARKED',
      deduct_class: i < 147,
    }));

    // Students page total is 188
    const stuBalance = getStudentClassBalance([pkg], sessions, 'STU_REHAAN');
    expect(stuBalance.totalPurchased).toBe(188);
    expect(getPackageTotalClasses(pkg, undefined, sessions)).toBe(188);

    // Without sessions, stale stored 189 caused 529
    expect(getPackageTotalClasses(pkg)).toBe(189);
    expect(Math.round(getPackagePerClassRate(pkg))).toBe(529);

    // With shared sessions argument, Finances and Renewal Step 2 both match Students page: 188 -> ₹532
    const finRate = calculateStudentPerClassRate('STU_REHAAN', [pkg], [], sessions);
    expect(finRate.hasRate).toBe(true);
    expect(Math.round(finRate.inrRate || 0)).toBe(532);
    expect(finRate.inrDisplay).toBe('₹532 / class');

    const records = buildStudentFinancialRecords([pkg], [], undefined, sessions);
    expect(records[0].perClassRate?.inrDisplay).toBe('₹532 / class');

    const step2Html = renderToStaticMarkup(
      <RenewalCurrentSummaryStep
        summary={{
          student: { student_id: 'STU_REHAAN', student_name: 'Rehaan' },
          package: pkg, cumulativePurchased: stuBalance.totalPurchased,
          cumulativeConsumed: stuBalance.totalConsumed, availableBalance: stuBalance.remaining,
          payments: [], schedules: [], sessions,
        }}
      />
    );
    expect(step2Html).toContain('₹532');
    expect(step2Html).not.toContain('₹529');
  });
});

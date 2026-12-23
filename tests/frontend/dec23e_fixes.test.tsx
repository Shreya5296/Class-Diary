import { describe, it, expect } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { getJoinClassState } from '../../src/domains/classes/joinClassState';
import { StudentList } from '../../src/domains/students/StudentList';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from '../../src/domains/classes/classTableLayout';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { ClassScheduleMobileList } from '../../src/domains/classes/ClassScheduleMobileList';
import { EditSessionNotesModal } from '../../src/domains/classes/EditSessionNotesModal';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { formatCurrency, formatRateAmount } from '../../src/lib/currencyFormat';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { checkFeeAlert } from '../../src/domains/dashboard/attentionAlertsHelpers';

describe('Dec 23e Fix Round (Items 1–8)', () => {
  it('Item 1: dashboard class rows use a compact two-row structure with bounded note block and bottom-right actions', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/dashboard/todayClassesSection.module.css'), 'utf8');
    expect(css).toMatch(/\.imminentBanner\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    expect(css).toMatch(/\.otherClassRow\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/);
    expect(css).toMatch(/\.rowTop\s*\{[^}]*display:\s*flex;[^}]*justify-content:\s*space-between;/);
    expect(css).toMatch(/\.rowBottom\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;[^}]*align-items:\s*flex-end;/);
    expect(css).toMatch(/\.rowNoteSlot\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
    expect(css).toMatch(/\.lastClassBlock\s*\{[^}]*margin-top:\s*0;[^}]*width:\s*100%;[^}]*max-width:\s*100%;[^}]*min-width:\s*0;/);
  });

  it('Item 2: getJoinClassState enforces today (IST), upcoming, and valid http/https URL across all surfaces', () => {
    const todayKey = '2026-12-23';
    const tomorrowKey = '2026-12-24';
    const yesterdayKey = '2026-12-22';

    // Today + upcoming + valid URL -> enabled
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', schedule_date: todayKey },
      joinUrl: 'https://meet.google.com/abc-defg-hij',
      todayKey,
    })).toEqual({ mode: 'enabled', canJoin: true, label: 'Join Class ↗' });

    // Today + upcoming + missing or invalid URL -> disabled
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', schedule_date: todayKey },
      joinUrl: '',
      todayKey,
    })).toEqual({ mode: 'disabled', canJoin: false, label: 'Join Class', title: 'No meeting link' });
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', schedule_date: todayKey },
      joinUrl: 'javascript:alert(1)',
      todayKey,
    })).toEqual({ mode: 'disabled', canJoin: false, label: 'Join Class', title: 'No meeting link' });

    // Other days (past & future) -> hidden even with valid URL
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', schedule_date: tomorrowKey },
      joinUrl: 'https://meet.google.com/abc-defg-hij',
      todayKey,
    }).mode).toBe('hidden');
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', schedule_date: yesterdayKey },
      joinUrl: 'https://meet.google.com/abc-defg-hij',
      todayKey,
    }).mode).toBe('hidden');

    // IST day boundary: 2026-12-22T20:00:00Z is 2026-12-23T01:30:00+05:30 (IST)
    expect(getJoinClassState({
      session: { session_status: 'SCHEDULED', scheduled_start: '2026-12-22T20:00:00Z' },
      joinUrl: 'https://zoom.us/j/123456',
      nowMs: Date.parse('2026-12-22T21:00:00Z'),
      timeZone: 'Asia/Kolkata',
    }).mode).toBe('enabled');

    // Finished/marked today -> hidden
    expect(getJoinClassState({
      session: { session_status: 'COMPLETED', attendance_status: 'PRESENT', schedule_date: todayKey },
      joinUrl: 'https://meet.google.com/abc-defg-hij',
      todayKey,
    }).mode).toBe('hidden');
    expect(getJoinClassState({
      session: { session_status: 'CANCELLED', schedule_date: todayKey },
      joinUrl: 'https://meet.google.com/abc-defg-hij',
      todayKey,
    }).mode).toBe('hidden');

    // Week view builder delegates to the same shared rule
    const cols = buildDayColumns({
      datedSessions: [{
        session_id: 'w1', student_id: 'S1', student_name: 'Aarav',
        schedule_date: '2099-01-10', schedule_time: '17:00', start_time: '17:00',
        duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        meeting_url: 'https://meet.google.com/abc-defg-hij',
      }],
      recurringSchedules: [], students: [], weekDates: ['2099-01-10'], activeTz: 'Asia/Kolkata',
    });
    expect(cols[0].events[0].canJoin).toBe(false);
  });

  it('Item 3: Students table uses 6 columns in exact order with split consumed/remaining and make-up line under remaining', () => {
    expect(Object.keys(STUDENT_TABLE_COLUMNS)).toEqual([
      'student', 'subject', 'schedule', 'classesConsumed', 'classesRemaining', 'meetingLink',
    ]);
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 13% 17% 15% 16% 20%');

    const stu = { student_id: 'S1', student_name: 'Riya', subject: 'Math', status: 'ACTIVE', primary_meeting_link: 'https://meet.google.com/abc-defg-hij' };
    const summary4 = getCreditBookingSummary([], 'S1', 4, Date.now(), 4);
    const listHtml = renderToStaticMarkup(
      <AuthProvider>
        <StudentList
          students={[stu]} activeTab="ACTIVE" onSelectStudent={() => {}} onEditStudent={() => {}}
          aggregates={{
            loading: false, refetch: async () => {},
            getStudentBalance: () => ({ totalPurchased: 30, totalConsumed: 26, packages: [] }),
            getStudentBookingSummary: () => summary4,
            getStudentLastCompletedDate: () => null,
            getStudentSchedule: () => [],
            getStudentFinancials: () => ({ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }),
          } as any}
        />
      </AuthProvider>
    );
    const headers = Array.from(listHtml.matchAll(/<th[^>]*>([^<]+)<\/th>/g)).map((m) => m[1]);
    expect(headers).toEqual(['Student Name', 'Subjects', 'Class Schedule', 'Classes Consumed', 'Classes Remaining', 'Meeting Link']);
    expect(listHtml).toContain('26/30');
    expect(listHtml.indexOf('4 make-up classes pending to be scheduled')).toBeGreaterThan(listHtml.indexOf('4/30'));

    const noMakeupHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={stu} isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 30, totalConsumed: 27, packages: [] }}
          bookingSummary={getCreditBookingSummary([], 'S1', 3, Date.now(), 0)}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(noMakeupHtml).not.toContain('make-up');
  });

  it('Item 4 & Item 5: Class Schedule splits Balance into Classes Consumed / Classes Remaining, syncs mobile, and aligns pencil', () => {
    expect(Object.keys(CLASS_TABLE_COLUMNS)).toEqual(['student', 'date', 'classesConsumed', 'classesRemaining', 'attendance', 'notes']);
    const baseSum = Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, false), 10), 0);
    const selSum = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10) + Object.keys(CLASS_TABLE_COLUMNS).reduce((s, k) => s + parseInt(getClassColumnWidth(k as any, true), 10), 0);
    expect(baseSum).toBe(100);
    expect(selSum).toBe(100);

    const summary = getCreditBookingSummary([], 'S1', 3, Date.now(), 2);
    const sess = { session_id: 'c1', student_id: 'S1', student_name: 'Riya', schedule_date: '2026-12-23', schedule_time: '17:00', start_time: '17:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED' };
    const cols = buildClassScheduleColumns({
      activeTab: 'upcoming',
      getStudentConsumedClasses: () => ({ consumed: 27, purchased: 30 }),
      getStudentBookingSummary: () => summary,
      handleUpdateStatus: async () => {},
      onEditNotes: () => {},
    });
    expect(renderToStaticMarkup(<>{cols[2].render?.(sess)}</>)).toContain('27/30');
    const remHtml = renderToStaticMarkup(<>{cols[3].render?.(sess)}</>);
    expect(remHtml).toContain('3/30');
    expect(remHtml).toContain('0 classes scheduled');

    const mobileHtml = renderToStaticMarkup(
      <ClassScheduleMobileList
        sessions={[sess]} activeTab="upcoming"
        getStudentConsumedClasses={() => ({ consumed: 27, purchased: 30 })}
        getStudentBookingSummary={() => summary}
        handleUpdateStatus={async () => {}} onEditNotes={() => {}}
      />
    );
    expect(mobileHtml).toContain('Classes Consumed');
    expect(mobileHtml).toContain('Classes Remaining');
    expect(mobileHtml).toContain('27/30');
    expect(mobileHtml).toContain('3/30');
    expect(mobileHtml).toContain('0 classes scheduled');

    const css = fs.readFileSync(path.join(process.cwd(), 'src/domains/classes/classSchedule.module.css'), 'utf8');
    expect(css).toMatch(/\.colNotesRow\s*\{[^}]*align-items:\s*center;[^}]*padding-right:\s*var\(--space-2\);/);
  });

  it('Item 6: EditSessionNotesModal disables Save when note is empty or whitespace-only', () => {
    const emptyHtml = renderToStaticMarkup(
      <EditSessionNotesModal
        isOpen session={{ session_id: 's1', student_id: 'S1', start_time: '10:00', duration_minutes: 60, status: 'COMPLETED', session_notes: '' }}
        onClose={() => {}} onSaved={() => {}}
      />
    );
    expect(emptyHtml).toMatch(/<button[^>]*disabled=""[^>]*type="submit"[^>]*>Save Notes<\/button>/);

    const existingHtml = renderToStaticMarkup(
      <EditSessionNotesModal
        isOpen session={{ session_id: 's2', student_id: 'S1', start_time: '10:00', duration_minutes: 60, status: 'COMPLETED', session_notes: 'Covered fractions' }}
        onClose={() => {}} onSaved={() => {}}
      />
    );
    expect(existingHtml).toMatch(/<button[^>]*type="submit"[^>]*>Save Notes<\/button>/);
    expect(existingHtml).not.toMatch(/<button[^>]*disabled=""[^>]*type="submit"[^>]*>Save Notes<\/button>/);
  });

  it('Item 7: currencyFormat rounds all displayed amounts to whole numbers with Math.round', () => {
    expect(formatCurrency(1234.4, true, 'INR')).toBe('₹1,234');
    expect(formatCurrency(1234.5, true, 'INR')).toBe('₹1,235');
    expect(formatCurrency(1500.0, true, 'INR')).toBe('₹1,500');
    expect(formatCurrency(-0.2, true, 'INR')).toBe('₹0');
    expect(formatRateAmount(531.9149, true, 'INR')).toBe('₹532');
    expect(formatRateAmount(390.4, true, 'INR')).toBe('₹390');
    expect(checkFeeAlert({ outstanding_balance: 1234.6, status: 'OVERDUE', currency: 'INR' }, '2026-12-23')?.reason).toBe('Fee overdue: ₹1,235');
  });

  it('Item 8: disabled AttendanceControl buttons expose "Opens when the class starts" hint via wrapper title and aria-describedby', () => {
    const html = renderToStaticMarkup(
      <AttendanceControl
        status="SCHEDULED" creditEffect="PENDING"
        session={{ session_id: 's1', student_id: 'S1', schedule_date: '2099-05-01', schedule_time: '18:00', status: 'SCHEDULED' }}
        onUpdateStatus={async () => {}}
      />
    );
    expect(html).toContain('Opens when the class starts');
    expect(html).toContain('aria-describedby=');
    expect(html).toContain('attBtnWrap');
  });
});

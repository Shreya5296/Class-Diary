import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CalendarViewContent } from '../../src/domains/calendar/CalendarViewContent';
import { StudentFinancialCardView } from '../../src/domains/students/StudentFinancialCardView';
import { applyAttendancePatchToDashboard, buildAttendancePatchFromResponse } from '../../src/domains/classes/classCachePatch';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import { ExternalCalendarPanel } from '../../src/domains/calendar/ExternalCalendarPanel';
import { DayColumnData } from '../../src/domains/calendar/calendarTypes';

describe('Ten-fix round regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('FIX 1: ExternalCalendarPanel shows Syncing... while hasLoaded is false (cached copy not yet replaced)', () => {
    const html = renderToStaticMarkup(
      <ExternalCalendarPanel
        calendars={[{ calendar_id: 'c1', name: 'Bambinos', colour_key: 'purple', enabled: true, last_synced_at: '2026-12-30T10:00:00Z' }]}
        stale={true}
        hasLoaded={false}
        lastSyncedAt="2026-12-30T10:00:00Z"
        onToggleEnabled={vi.fn(async () => {})}
        onRemove={vi.fn(async () => {})}
      />
    );
    expect(html).toContain('Syncing...');
    expect(html).toContain('data-sync-state="syncing"');
  });

  it('FIX 3: applyAttendancePatchToDashboard updates student.consumed_classes and remaining_classes immediately', () => {
    const prev: any = {
      students: [{ student_id: 'STU_1', total_purchased_classes: 3, consumed_classes: 0, remaining_classes: 3 }],
      packages: [{ package_id: 'PKG_1', student_id: 'STU_1', classes_purchased: 3, status: 'ACTIVE' }],
      classes: [{
        session_id: 'SES_1', student_id: 'STU_1', schedule_date: '2026-12-31',
        status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
        deduct_class: false, counts_toward_package: false,
      }],
    };
    const patch = buildAttendancePatchFromResponse('Attended', { session_id: 'SES_1', attendance_status: 'Attended', deduct_class: true } as any, 'Good');
    const next = applyAttendancePatchToDashboard(prev, 'SES_1', patch, { session_id: 'SES_1', student_id: 'STU_1' } as any)!;
    const bal = getStudentClassBalance(next.packages, next.classes, 'STU_1', next.students[0] as any);
    expect(bal.totalConsumed).toBe(1);
    expect(bal.remaining).toBe(2);
    expect(bal.totalPurchased).toBe(3);
  });

  it('FIX 4: CalendarViewContent in week view wires onSelectEvent to call onSelectDate for class chips', () => {
    const onSelectDate = vi.fn();
    const weekColumns: DayColumnData[] = [{
      dateKey: '2026-12-31', dayName: 'Thu', dayNumber: '31', isToday: true,
      events: [{
        id: 'SES_1', studentId: 'STU_1', studentName: 'Aarav', topic: 'Math', subject: 'Math',
        startIso: '2026-12-31T10:00:00+05:30', endIso: '2026-12-31T11:00:00+05:30',
        startTime12: '10:00 AM', endTime12: '11:00 AM', timeRange12: '10:00 AM–11:00 AM',
        durationMinutes: 60, startHour: 10, startMinute: 0, dateKey: '2026-12-31',
        isRecurring: false, status: 'SCHEDULED',
      }],
    }];
    const el = CalendarViewContent({
      viewMode: 'week', selectedDateStr: '2026-12-31', yearMonthStr: '2026-12',
      monthSessions: [], students: [], activeTz: 'Asia/Kolkata',
      dayEvents: [], weekColumns, externalEvents: [],
      onSelectDate, onSelectExternalEvent: vi.fn(),
    }) as React.ReactElement<{ onSelectEvent: (evt: any) => void }>;
    el.props.onSelectEvent(weekColumns[0].events[0]);
    expect(onSelectDate).toHaveBeenCalledWith('2026-12-31');
  });

  it('FIX 6: StudentFinancialCardView renders approximate INR beside foreign received amount', () => {
    const html = renderToStaticMarkup(
      <StudentFinancialCardView
        balances={[{ currency: 'AUD', totalPayable: 300, totalPaid: 300, outstanding: 0, availableCredit: 0, isReliable: true }]}
        inInrByCurrency={{ AUD: 16500 }}
      />
    );
    expect(html).toContain('A$300');
    expect(html).toContain('≈ ₹16,500');
  });
});

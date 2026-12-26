import { describe, it, expect } from 'vitest';
import { formatWeekRangeTitle } from '../../src/domains/calendar/calendarDateUtils';
import { formatDateDdMmYyyy } from '../../src/lib/dateFormat';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { formatCurrency } from '../../src/lib/currencyFormat';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('Fix Batch 4 — Calendar, Tables, Finance Currency & Navigation', () => {
  it('Fix 2: formatWeekRangeTitle formats week titles as DD/MM/YYYY – DD/MM/YYYY', () => {
    expect(formatWeekRangeTitle('2026-09-28', '2026-10-04')).toBe('28/09/2026 – 04/10/2026');
    expect(formatWeekRangeTitle('2026-10-26', '2026-10-31')).toBe('26/10/2026 – 31/10/2026');
    expect(formatWeekRangeTitle('2026-12-28', '2027-01-03')).toBe('28/12/2026 – 03/01/2027');
  });

  it('Fix 2: formatDateDdMmYyyy formats full dates as dd/mm/yyyy', () => {
    expect(formatDateDdMmYyyy('2026-10-04')).toBe('04/10/2026');
    expect(formatDateDdMmYyyy('2026-01-05')).toBe('05/01/2026');
    expect(formatDateDdMmYyyy(new Date(Date.UTC(2026, 9, 26, 12, 0, 0)))).toBe('26/10/2026');
    expect(formatDateDdMmYyyy(null)).toBe('—');
  });

  it('Fix 5: class schedule columns define balanced proportional widths summing to 100%', () => {
    const cols = buildClassScheduleColumns({
      todayKey: '2026-10-26',
      nowMs: Date.now(),
      getStudentConsumedClasses: () => ({ consumed: 2, purchased: 10 }),
      getStudentMeetingLink: () => undefined,
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });

    const widths = cols.map((c) => parseInt(c.width || '0', 10));
    const totalWidth = widths.reduce((sum, w) => sum + w, 0);
    expect(totalWidth).toBe(100);
    expect(cols).toHaveLength(6);
    expect(cols.find((c) => c.key === 'student')?.width).toBe('15%');
    expect(cols.find((c) => c.key === 'date')?.width).toBe('16%');
    expect(cols.find((c) => c.key === 'classesConsumed')?.width).toBe('14%');
    expect(cols.find((c) => c.key === 'classesRemaining')?.width).toBe('15%');
    expect(cols.find((c) => c.key === 'notes')?.width).toBe('19%');
    expect(cols.find((c) => c.key === 'attendance')?.width).toBe('21%');
    expect(cols.find((c) => c.key === 'start_time')).toBeUndefined();
    expect(cols.find((c) => c.key === 'join')).toBeUndefined();
  });

  it('Fix 6: foreign student currency (STU_005 GBP) formats correctly', () => {
    expect(formatCurrency(150, true, 'GBP')).toBe('£150');
    expect(formatCurrency(19000, true, 'INR')).toBe('₹19,000');
  });
});

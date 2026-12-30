import { describe, expect, it } from 'vitest';
import { mergeSliceByScope } from '../../src/context/appDataMerge';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { getStudentClassBalance } from '../../src/domains/packages/studentClassBalance';
import type { ClassSession } from '../../src/domains/classes/classTypes';
import type { Package } from '../../src/domains/packages/packageTypes';

const makeSession = (
  id: string | undefined,
  date: string,
  time: string,
  status: 'COMPLETED' | 'SCHEDULED',
  att: 'PRESENT' | 'ABSENT_UNEXCUSED' | 'NOT_MARKED'
): ClassSession => ({
  session_id: id ?? '',
  student_id: 'STU_009',
  schedule_date: date,
  schedule_time: time,
  status,
  session_status: status,
  attendance_status: att,
  counts_toward_package: att === 'PRESENT',
});

describe('duplicate session deduplication on merge and booking summary', () => {
  it('deduplicates repeated session_ids on full merge and recomputes booking counts', () => {
    const unique: ClassSession[] = [
      makeSession('STU_009__2026-10-07__14:30', '2026-10-07', '14:30', 'COMPLETED', 'PRESENT'),
      makeSession('STU_009__2026-10-14__14:30', '2026-10-14', '14:30', 'COMPLETED', 'PRESENT'),
      makeSession('STU_009__2026-10-21__14:30', '2026-10-21', '14:30', 'COMPLETED', 'ABSENT_UNEXCUSED'),
      makeSession('STU_009__2026-10-28__14:30', '2026-10-28', '14:30', 'COMPLETED', 'ABSENT_UNEXCUSED'),
    ];
    const futureDates = [
      '2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27',
      '2027-02-03', '2027-02-10', '2027-02-17', '2027-02-24',
      '2027-03-03', '2027-03-10', '2027-03-17', '2027-03-24',
      '2027-03-31', '2027-04-07', '2027-04-14', '2027-04-21',
      '2027-04-28', '2027-05-05', '2027-05-12', '2027-05-19', '2027-05-26',
    ];
    for (const d of futureDates) {
      unique.push(makeSession(`STU_009__${d}__14:30`, d, '14:30', 'SCHEDULED', 'NOT_MARKED'));
    }
    const duplicated = [...unique, ...unique.slice(-5)];
    expect(duplicated).toHaveLength(30);

    const { merged } = mergeSliceByScope(null, { classes: duplicated }, 'classes', false);
    expect(merged.classes).toHaveLength(25);
    expect(new Set(merged.classes.map((c) => c.session_id)).size).toBe(25);

    const pkg = [{ package_id: 'PKG_1', student_id: 'STU_009', total_classes: 24, status: 'ACTIVE' }] as Package[];
    const nowMs = new Date('2026-12-31T00:00:00Z').getTime();
    const bal = getStudentClassBalance(pkg, merged.classes, 'STU_009');
    expect(bal.totalConsumed).toBe(2);
    expect(bal.totalPurchased).toBe(24);
    expect(bal.remaining).toBe(22);

    const summary = getCreditBookingSummary(merged.classes, 'STU_009', bal.remaining, nowMs);
    expect(summary.bookedCount).toBe(21);
  });

  it('falls back to student_id + schedule_date + schedule_time when session_id is missing, last write wins', () => {
    const list: ClassSession[] = [
      { ...makeSession(undefined, '2027-04-28', '14:30', 'SCHEDULED', 'NOT_MARKED'), notes: 'first' },
      { ...makeSession(undefined, '2027-04-28', '14:30', 'SCHEDULED', 'NOT_MARKED'), notes: 'second' },
    ];
    const { merged } = mergeSliceByScope(null, { classes: list }, 'students', false);
    expect(merged.classes).toHaveLength(1);
    expect(merged.classes[0].notes).toBe('second');
  });
});

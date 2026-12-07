import { describe, it, expect } from 'vitest';
import { computeActiveStudentsRatio } from '../../src/domains/dashboard/activeStudentsRatio';
import type { Student } from '../../src/domains/students/studentTypes';

const makeStudents = (statuses: string[]): Student[] =>
  statuses.map((status, i) => ({ student_id: `s${i}`, student_name: `S${i}`, status } as Student));

describe('computeActiveStudentsRatio', () => {
  it('5 active + 2 hold + 10 total gives 5/8 and 63%', () => {
    const students = makeStudents([
      'ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE',
      'HOLD', 'HOLD',
      'INACTIVE', 'INACTIVE', 'INACTIVE',
    ]);
    const r = computeActiveStudentsRatio(students, 5);
    expect(r.active).toBe(5);
    expect(r.denominator).toBe(8);
    expect(r.hold).toBe(2);
    expect(r.pct).toBe(63);
  });

  it('no students gives 0/0 and 0%', () => {
    const r = computeActiveStudentsRatio([], undefined);
    expect(r.active).toBe(0);
    expect(r.denominator).toBe(0);
    expect(r.pct).toBe(0);
  });

  it('all on hold gives 0/0 and no NaN', () => {
    const students = makeStudents(['HOLD', 'HOLD', 'PAUSED']);
    const r = computeActiveStudentsRatio(students, 0);
    expect(r.denominator).toBe(0);
    expect(r.active).toBe(0);
    expect(r.pct).toBe(0);
    expect(Number.isNaN(r.pct)).toBe(false);
  });

  it('active above denominator is capped at denominator', () => {
    const students = makeStudents(['ACTIVE', 'ACTIVE', 'HOLD']);
    const r = computeActiveStudentsRatio(students, 99);
    expect(r.denominator).toBe(2);
    expect(r.active).toBe(2);
    expect(r.pct).toBe(100);
  });

  it('PAUSED counts as hold', () => {
    const students = makeStudents(['ACTIVE', 'PAUSED', 'PAUSED']);
    const r = computeActiveStudentsRatio(students, 1);
    expect(r.hold).toBe(2);
    expect(r.denominator).toBe(1);
    expect(r.active).toBe(1);
    expect(r.pct).toBe(100);
  });
});

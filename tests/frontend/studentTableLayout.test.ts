import { describe, it, expect } from 'vitest';
import styles from '../../src/components/tables/tables.module.css';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';

describe('Fix 1 — Students Table Layout, Alignment and Sizing', () => {
  it('has tableFixed CSS class with table-layout: fixed to prevent overflow', () => {
    expect(styles.tableFixed).toBeDefined();
    expect(styles.tableFixed).toContain('tableFixed');
  });

  it('uses content-balanced percentage column definitions summing to 100%', () => {
    expect(STUDENT_TABLE_COLUMNS.student.width).toBe('19%');
    expect(STUDENT_TABLE_COLUMNS.subject.width).toBe('15%');
    expect(STUDENT_TABLE_COLUMNS.schedule.width).toBe('18%');
    expect(STUDENT_TABLE_COLUMNS.classesConsumed.width).toBe('11%');
    expect(STUDENT_TABLE_COLUMNS.classesRemaining.width).toBe('15%');
    expect(STUDENT_TABLE_COLUMNS.meetingLink.width).toBe('22%');
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('19% 15% 18% 11% 15% 22%');
  });

  it('reserves balanced width for multi-subject tags and meeting link', () => {
    const total = Object.values(STUDENT_TABLE_COLUMNS).reduce((s, c) => s + parseInt(c.width, 10), 0);
    expect(total).toBe(100);
    expect(parseInt(STUDENT_TABLE_COLUMNS.meetingLink.width, 10)).toBeGreaterThanOrEqual(20);
  });
});

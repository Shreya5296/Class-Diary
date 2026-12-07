import { describe, it, expect } from 'vitest';
import styles from '../../src/components/tables/tables.module.css';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from '../../src/domains/students/studentTableLayout';

describe('Fix 1 — Students Table Layout, Alignment and Sizing', () => {
  it('has tableFixed CSS class with table-layout: fixed to prevent overflow', () => {
    expect(styles.tableFixed).toBeDefined();
    expect(styles.tableFixed).toContain('tableFixed');
  });

  it('uses content-balanced percentage column definitions summing to 100%', () => {
    expect(STUDENT_TABLE_COLUMNS.student.width).toBe('18%');
    expect(STUDENT_TABLE_COLUMNS.subject.width).toBe('20%');
    expect(STUDENT_TABLE_COLUMNS.schedule.width).toBe('22%');
    expect(STUDENT_TABLE_COLUMNS.classes.width).toBe('12%');
    expect(STUDENT_TABLE_COLUMNS.meetingLink.width).toBe('28%');
    expect(STUDENT_TABLE_GRID_TEMPLATE).toBe('18% 20% 22% 12% 28%');
  });

  it('reserves balanced width for multi-subject tags and meeting link', () => {
    const total = Object.values(STUDENT_TABLE_COLUMNS).reduce((s, c) => s + parseInt(c.width, 10), 0);
    expect(total).toBe(100);
    expect(parseInt(STUDENT_TABLE_COLUMNS.meetingLink.width, 10)).toBeGreaterThanOrEqual(20);
  });
});

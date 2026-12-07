export interface ColumnStyle {
  width: string;
  whiteSpace?: 'nowrap' | 'normal';
}

export const STUDENT_TABLE_COLUMNS = {
  student: { width: '18%' },
  subject: { width: '28%' },
  schedule: { width: '22%' },
  classes: { width: '12%' },
  meetingLink: { width: '20%' },
} as const;

export const STUDENT_TABLE_GRID_TEMPLATE = [
  STUDENT_TABLE_COLUMNS.student.width,
  STUDENT_TABLE_COLUMNS.subject.width,
  STUDENT_TABLE_COLUMNS.schedule.width,
  STUDENT_TABLE_COLUMNS.classes.width,
  STUDENT_TABLE_COLUMNS.meetingLink.width,
].join(' ');

export type StudentTableColumnKey = keyof typeof STUDENT_TABLE_COLUMNS;

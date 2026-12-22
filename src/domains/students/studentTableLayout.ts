export const STUDENT_TABLE_COLUMNS = {
  student: { width: '19%' },
  subject: { width: '16%' },
  schedule: { width: '20%' },
  classes: { width: '20%' },
  meetingLink: { width: '25%' },
} as const;

export const STUDENT_TABLE_GRID_TEMPLATE = [
  STUDENT_TABLE_COLUMNS.student.width,
  STUDENT_TABLE_COLUMNS.subject.width,
  STUDENT_TABLE_COLUMNS.schedule.width,
  STUDENT_TABLE_COLUMNS.classes.width,
  STUDENT_TABLE_COLUMNS.meetingLink.width,
].join(' ');

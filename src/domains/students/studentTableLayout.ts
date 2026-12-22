export const STUDENT_TABLE_COLUMNS = {
  student: { width: '19%' },
  subject: { width: '15%' },
  schedule: { width: '18%' },
  classesConsumed: { width: '11%' },
  classesRemaining: { width: '15%' },
  meetingLink: { width: '22%' },
} as const;

export const STUDENT_TABLE_GRID_TEMPLATE = [
  STUDENT_TABLE_COLUMNS.student.width,
  STUDENT_TABLE_COLUMNS.subject.width,
  STUDENT_TABLE_COLUMNS.schedule.width,
  STUDENT_TABLE_COLUMNS.classesConsumed.width,
  STUDENT_TABLE_COLUMNS.classesRemaining.width,
  STUDENT_TABLE_COLUMNS.meetingLink.width,
].join(' ');

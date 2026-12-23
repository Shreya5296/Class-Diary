export const STUDENT_TABLE_COLUMNS = {
  student: { header: 'Student Name', width: '19%' },
  subject: { header: 'Subjects', width: '13%' },
  schedule: { header: 'Class Schedule', width: '17%' },
  classesConsumed: { header: 'Classes Consumed', width: '15%' },
  classesRemaining: { header: 'Classes Remaining', width: '16%' },
  meetingLink: { header: 'Meeting Link', width: '20%' },
} as const;

export const STUDENT_TABLE_GRID_TEMPLATE = [
  STUDENT_TABLE_COLUMNS.student.width,
  STUDENT_TABLE_COLUMNS.subject.width,
  STUDENT_TABLE_COLUMNS.schedule.width,
  STUDENT_TABLE_COLUMNS.classesConsumed.width,
  STUDENT_TABLE_COLUMNS.classesRemaining.width,
  STUDENT_TABLE_COLUMNS.meetingLink.width,
].join(' ');

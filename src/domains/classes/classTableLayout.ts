export const CLASS_TABLE_COLUMNS = {
  student: {
    key: 'student',
    header: 'Student Name',
    width: '19%',
    minWidth: '170px',
    maxWidth: '210px',
  },
  date: {
    key: 'date',
    header: 'Date',
    width: '15%',
    minWidth: '130px',
    maxWidth: '165px',
  },
  consumed: {
    key: 'consumed',
    header: 'Balance',
    width: '12%',
    minWidth: '95px',
    maxWidth: '125px',
  },
  attendance: {
    key: 'attendance',
    header: 'Status',
    width: '30%',
    minWidth: '240px',
  },
  notes: {
    key: 'notes',
    header: 'Notes',
    width: '24%',
    minWidth: '170px',
  },
} as const;

export type ClassTableColumnKey = keyof typeof CLASS_TABLE_COLUMNS;

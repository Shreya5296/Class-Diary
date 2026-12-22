export const CLASS_SELECT_COLUMN_WIDTH = '4%';

export const CLASS_TABLE_COLUMNS = {
  student: {
    key: 'student',
    header: 'Student Name',
    width: '18%',
    minWidth: '155px',
    maxWidth: '200px',
  },
  date: {
    key: 'date',
    header: 'Date',
    width: '12%',
    minWidth: '105px',
    maxWidth: '140px',
  },
  classesConsumed: {
    key: 'classesConsumed',
    header: 'Classes Consumed',
    width: '10%',
    minWidth: '85px',
    maxWidth: '110px',
  },
  classesRemaining: {
    key: 'classesRemaining',
    header: 'Classes Remaining',
    width: '15%',
    minWidth: '115px',
    maxWidth: '155px',
  },
  attendance: {
    key: 'attendance',
    header: 'Status',
    width: '22%',
    minWidth: '180px',
  },
  notes: {
    key: 'notes',
    header: 'Notes',
    width: '23%',
    minWidth: '160px',
  },
} as const;

type ClassTableColumnKey = keyof typeof CLASS_TABLE_COLUMNS;

export function getClassColumnWidth(key: ClassTableColumnKey, withSelect: boolean): string {
  if (!withSelect) return CLASS_TABLE_COLUMNS[key].width;
  if (key === 'notes') {
    const base = parseInt(CLASS_TABLE_COLUMNS.notes.width, 10);
    const select = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10);
    return `${base - select}%`;
  }
  return CLASS_TABLE_COLUMNS[key].width;
}

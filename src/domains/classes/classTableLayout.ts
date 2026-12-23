export const CLASS_SELECT_COLUMN_WIDTH = '4%';

export const CLASS_TABLE_COLUMNS = {
  student: {
    key: 'student',
    header: 'Student Name',
    width: '17%',
    minWidth: '155px',
    maxWidth: '200px',
  },
  date: {
    key: 'date',
    header: 'Date',
    width: '11%',
    minWidth: '100px',
    maxWidth: '135px',
  },
  classesConsumed: {
    key: 'classesConsumed',
    header: 'Classes Consumed',
    width: '15%',
    minWidth: '140px',
    maxWidth: '165px',
  },
  classesRemaining: {
    key: 'classesRemaining',
    header: 'Classes Remaining',
    width: '16%',
    minWidth: '145px',
    maxWidth: '175px',
  },
  attendance: {
    key: 'attendance',
    header: 'Status',
    width: '21%',
    minWidth: '180px',
  },
  notes: {
    key: 'notes',
    header: 'Notes',
    width: '20%',
    minWidth: '150px',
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

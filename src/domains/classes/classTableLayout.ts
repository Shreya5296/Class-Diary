export const CLASS_SELECT_COLUMN_WIDTH = '4%';

export const CLASS_TABLE_COLUMNS = {
  student: {
    key: 'student',
    header: 'Student Name',
    width: '20%',
    minWidth: '170px',
    maxWidth: '210px',
  },
  date: {
    key: 'date',
    header: 'Date',
    width: '16%',
    minWidth: '130px',
    maxWidth: '165px',
  },
  consumed: {
    key: 'consumed',
    header: 'Balance',
    width: '15%',
    minWidth: '95px',
    maxWidth: '125px',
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
    width: '27%',
    minWidth: '170px',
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

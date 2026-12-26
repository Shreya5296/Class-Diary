export const CLASS_SELECT_COLUMN_WIDTH = '4%';

export const CLASS_TABLE_COLUMNS = {
  student: {
    key: 'student',
    header: 'Student Name',
    width: '15%',
    minWidth: '140px',
    maxWidth: '200px',
  },
  date: {
    key: 'date',
    header: 'Date',
    width: '16%',
    minWidth: '150px',
    maxWidth: '190px',
  },
  classesConsumed: {
    key: 'classesConsumed',
    header: 'Classes Consumed',
    width: '14%',
    minWidth: '130px',
    maxWidth: '165px',
  },
  classesRemaining: {
    key: 'classesRemaining',
    header: 'Classes Remaining',
    width: '15%',
    minWidth: '140px',
    maxWidth: '175px',
  },
  attendance: {
    key: 'attendance',
    header: 'Status',
    width: '21%',
    minWidth: '185px',
  },
  notes: {
    key: 'notes',
    header: 'Notes',
    width: '19%',
    minWidth: '145px',
  },
} as const;

export const CLASS_PAST_WIDTHS: Record<ClassTableColumnKey, string> = {
  student: '14%',
  date: '16%',
  classesConsumed: '15%',
  classesRemaining: '16%',
  attendance: '13%',
  notes: '26%',
};

type ClassTableColumnKey = keyof typeof CLASS_TABLE_COLUMNS;

export function getClassColumnWidth(key: ClassTableColumnKey, withSelect: boolean, tab?: 'upcoming' | 'past'): string {
  const baseWidth = tab === 'past' ? CLASS_PAST_WIDTHS[key] : CLASS_TABLE_COLUMNS[key].width;
  if (!withSelect) return baseWidth;
  if (key === 'notes') {
    const base = parseInt(baseWidth, 10);
    const select = parseInt(CLASS_SELECT_COLUMN_WIDTH, 10);
    return `${base - select}%`;
  }
  return baseWidth;
}

import { LibraryCell } from './libraryTypes';

export type LibraryFieldType = 'text' | 'number' | 'url';

export interface LibraryRowFieldDef {
  header: string;
  label: string;
  type: LibraryFieldType;
  required: boolean;
  isCourse: boolean;
  isLesson: boolean;
}

export type LibraryRowFormMode = 'add-lesson' | 'add-course' | 'edit';

export function getLibraryFieldType(header: string): LibraryFieldType {
  const lower = header.trim().toLowerCase();
  if (lower.includes('link')) return 'url';
  if (lower === '#' || lower === 'course order') return 'number';
  return 'text';
}

export function buildLibraryRowFields(
  headers: string[],
  mode: LibraryRowFormMode
): LibraryRowFieldDef[] {
  const fields: LibraryRowFieldDef[] = [];
  for (let i = 0; i < headers.length; i++) {
    const trimmed = headers[i].trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    const isCourse = lower === 'course';
    const isLesson = lower === 'lesson';
    const required =
      (isLesson && (mode === 'add-lesson' || mode === 'edit')) ||
      (isCourse && mode === 'add-course');
    fields.push({
      header: trimmed,
      label: trimmed,
      type: getLibraryFieldType(trimmed),
      required,
      isCourse,
      isLesson,
    });
  }
  return fields;
}

export function buildInitialRowValues(
  headers: string[],
  row?: LibraryCell[],
  prefillCourse?: string
): Record<string, string> {
  const values: Record<string, string> = {};
  for (let i = 0; i < headers.length; i++) {
    const trimmed = headers[i].trim();
    if (!trimmed) continue;
    const cell = row ? row[i] : undefined;
    let val = cell === undefined || cell === null ? '' : String(cell);
    if (!row && trimmed.toLowerCase() === 'course' && prefillCourse) {
      val = prefillCourse;
    }
    values[trimmed] = val;
  }
  return values;
}

const PRIMARY_FIELD_RANKS: Record<string, number> = {
  lesson: 0, topic: 0, project: 0, title: 0,
  grade: 1, level: 1,
  course: 2,
  'deck link': 3, deck: 3, link: 3, url: 3,
  'extra link': 4, homework: 4, worksheet: 4,
};

function getPrimaryFieldRank(header: string): number {
  const lower = header.trim().toLowerCase();
  if (lower in PRIMARY_FIELD_RANKS) return PRIMARY_FIELD_RANKS[lower];
  if (lower.includes('deck')) return 3;
  return -1;
}

export function partitionLibraryRowFields(fields: LibraryRowFieldDef[]): {
  primaryFields: LibraryRowFieldDef[];
  moreFields: LibraryRowFieldDef[];
} {
  const primary: Array<{ field: LibraryRowFieldDef; rank: number; idx: number }> = [];
  const moreFields: LibraryRowFieldDef[] = [];
  fields.forEach((field, idx) => {
    const rank = getPrimaryFieldRank(field.header);
    if (rank !== -1 || field.required) primary.push({ field, rank: rank === -1 ? 99 : rank, idx });
    else moreFields.push(field);
  });
  primary.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx));
  return { primaryFields: primary.map((p) => p.field), moreFields };
}

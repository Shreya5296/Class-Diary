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

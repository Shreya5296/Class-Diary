import { findGradeColumn, findLevelColumn, findStrictGradeColumn } from './libraryGradeFilter';
import { LibraryCell } from './libraryTypes';

export const UNASSIGNED_GRADE_VALUE = '__UNASSIGNED__';

export interface LibraryFilters {
  grade: string;
  level?: string;
  course: string;
  hasDeck: boolean;
}

export const EMPTY_LIBRARY_FILTERS: LibraryFilters = {
  grade: '',
  level: '',
  course: '',
  hasDeck: false,
};

export const DEFAULT_LIBRARY_FILTERS: LibraryFilters = {
  grade: '',
  level: '',
  course: '',
  hasDeck: true,
};

export function splitLibraryMultiValue(cell: LibraryCell | undefined): string[] {
  if (cell === undefined || cell === null) return [];
  return String(cell)
    .split(' / ')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function findCourseColumnIndex(headers: string[]): number {
  for (let i = 0; i < headers.length; i++) {
    if (headers[i].trim().toLowerCase() === 'course') return i;
  }
  return -1;
}

export function findLessonColumnIndex(headers: string[]): number {
  for (let i = 0; i < headers.length; i++) {
    if (headers[i].trim().toLowerCase() === 'lesson') return i;
  }
  return -1;
}

export function hasLinkColumn(headers: string[]): boolean {
  return headers.some((h) => h.trim().toLowerCase().includes('link'));
}

export function rowHasDeck(rowLinks: (string | null)[] | undefined): boolean {
  if (!Array.isArray(rowLinks)) return false;
  return rowLinks.some((link) => link !== null && link !== '');
}

export function applyFilters(
  rows: LibraryCell[][],
  links: (string | null)[][],
  headers: string[],
  filters: LibraryFilters
): number[] {
  const gradeCol = filters.grade ? (findStrictGradeColumn(headers) ?? findGradeColumn(headers)) : null;
  if (filters.grade && !gradeCol) return [];

  const levelCol = filters.level ? findLevelColumn(headers) : null;
  if (filters.level && !levelCol) return [];

  const courseIdx = filters.course ? findCourseColumnIndex(headers) : -1;
  if (filters.course && courseIdx === -1) return [];

  const matchedIndexes: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (filters.grade && gradeCol) {
      if (filters.grade === UNASSIGNED_GRADE_VALUE) {
        if (splitLibraryMultiValue(row[gradeCol.index]).length > 0) continue;
      } else if (!splitLibraryMultiValue(row[gradeCol.index]).includes(filters.grade)) {
        continue;
      }
    }
    if (filters.level && levelCol) {
      if (filters.level === UNASSIGNED_GRADE_VALUE) {
        if (splitLibraryMultiValue(row[levelCol.index]).length > 0) continue;
      } else if (!splitLibraryMultiValue(row[levelCol.index]).includes(filters.level)) {
        continue;
      }
    }
    if (filters.course && courseIdx !== -1 && !splitLibraryMultiValue(row[courseIdx]).includes(filters.course)) {
      continue;
    }
    if (filters.hasDeck && !rowHasDeck(links[i])) {
      continue;
    }
    matchedIndexes.push(i);
  }
  return matchedIndexes;
}

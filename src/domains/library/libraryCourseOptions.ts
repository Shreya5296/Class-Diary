import { findCourseColumnIndex, splitLibraryMultiValue, UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import { findGradeColumn, findLevelColumn, findStrictGradeColumn } from './libraryGradeFilter';
import { LibraryCell } from './libraryTypes';

export function getLibraryCourseOptions(
  rows: LibraryCell[][],
  headers: string[],
  selectedGrade: string,
  selectedLevel = ''
): string[] {
  const courseIdx = findCourseColumnIndex(headers);
  if (courseIdx === -1) return [];

  const gradeCol = selectedGrade ? (findStrictGradeColumn(headers) ?? findGradeColumn(headers)) : null;
  if (selectedGrade && !gradeCol) return [];
  const levelCol = selectedLevel ? findLevelColumn(headers) : null;
  if (selectedLevel && !levelCol) return [];

  const unique = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (selectedGrade && gradeCol) {
      if (selectedGrade === UNASSIGNED_GRADE_VALUE) {
        if (splitLibraryMultiValue(row[gradeCol.index]).length > 0) continue;
      } else if (!splitLibraryMultiValue(row[gradeCol.index]).includes(selectedGrade)) {
        continue;
      }
    }
    if (selectedLevel && levelCol) {
      if (selectedLevel === UNASSIGNED_GRADE_VALUE) {
        if (splitLibraryMultiValue(row[levelCol.index]).length > 0) continue;
      } else if (!splitLibraryMultiValue(row[levelCol.index]).includes(selectedLevel)) {
        continue;
      }
    }
    const parts = splitLibraryMultiValue(row[courseIdx]);
    for (let p = 0; p < parts.length; p++) {
      unique.add(parts[p]);
    }
  }

  return Array.from(unique).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

export function resolveLibraryCourseOptions(
  activeRows: { rows: LibraryCell[][]; headers: string[]; has_more?: boolean } | null,
  tabCourseValues: string[] | undefined,
  selectedGrade: string,
  selectedLevel = ''
): string[] {
  if (activeRows && !activeRows.has_more) return getLibraryCourseOptions(activeRows.rows, activeRows.headers, selectedGrade, selectedLevel);
  if (tabCourseValues && !selectedGrade && !selectedLevel) return tabCourseValues;
  return activeRows ? getLibraryCourseOptions(activeRows.rows, activeRows.headers, selectedGrade, selectedLevel) : [];
}

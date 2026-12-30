import { findCourseColumnIndex, splitLibraryMultiValue } from './libraryFilters';
import { findGradeColumn, findStrictGradeColumn } from './libraryGradeFilter';
import { LibraryCell } from './libraryTypes';

export function getLibraryCourseOptions(
  rows: LibraryCell[][],
  headers: string[],
  selectedGrade: string
): string[] {
  const courseIdx = findCourseColumnIndex(headers);
  if (courseIdx === -1) return [];

  const gradeCol = selectedGrade ? (findStrictGradeColumn(headers) ?? findGradeColumn(headers)) : null;
  if (selectedGrade && !gradeCol) return [];

  const unique = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (selectedGrade && gradeCol && !splitLibraryMultiValue(row[gradeCol.index]).includes(selectedGrade)) {
      continue;
    }
    const parts = splitLibraryMultiValue(row[courseIdx]);
    for (let p = 0; p < parts.length; p++) {
      unique.add(parts[p]);
    }
  }

  return Array.from(unique).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

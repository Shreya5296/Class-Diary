import { LibraryCell } from './libraryTypes';

export const ALL_GRADES_VALUE = 'ALL';

export interface GradeColumnInfo {
  index: number;
  label: string;
}

export function findStickyColumnIndex(headers: string[]): number {
  let subjectLevelIdx = -1;

  for (let i = 0; i < headers.length; i++) {
    const lower = headers[i].trim().toLowerCase();
    if (lower === 'level') return i;
    if (subjectLevelIdx === -1 && lower === 'subject / level') {
      subjectLevelIdx = i;
    }
  }

  return subjectLevelIdx === -1 ? 0 : subjectLevelIdx;
}

export function findGradeColumn(headers: string[]): GradeColumnInfo | null {
  let levelIdx = -1;
  let levelLabel = '';

  for (let i = 0; i < headers.length; i++) {
    const trimmed = headers[i].trim();
    const lower = trimmed.toLowerCase();
    if (lower === 'grade') {
      return { index: i, label: trimmed };
    }
    if (levelIdx === -1 && lower === 'level') {
      levelIdx = i;
      levelLabel = trimmed;
    }
  }

  return levelIdx === -1 ? null : { index: levelIdx, label: levelLabel };
}

function splitGradeCell(cell: LibraryCell | undefined): string[] {
  if (cell === undefined || cell === null) return [];
  return String(cell)
    .split(' / ')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function gradeSortKey(value: string): { bucket: number; num: number; text: string } {
  const lower = value.toLowerCase();
  if (lower === 'kg') return { bucket: 0, num: 0, text: lower };
  if (lower === 'level 0') return { bucket: 1, num: 0, text: lower };
  const gradeMatch = /^grade\s+(\d+)$/i.exec(value.trim());
  if (gradeMatch) return { bucket: 2, num: Number(gradeMatch[1]), text: lower };
  return { bucket: 3, num: 0, text: value };
}

export function compareGradeValues(a: string, b: string): number {
  const ka = gradeSortKey(a);
  const kb = gradeSortKey(b);
  if (ka.bucket !== kb.bucket) return ka.bucket - kb.bucket;
  if (ka.bucket === 2 && ka.num !== kb.num) return ka.num - kb.num;
  return ka.text.localeCompare(kb.text, undefined, { sensitivity: 'base' });
}

export function extractGradeOptions(rows: LibraryCell[][], colIndex: number): string[] {
  const unique = new Set<string>();
  for (let r = 0; r < rows.length; r++) {
    const parts = splitGradeCell(rows[r][colIndex]);
    for (let p = 0; p < parts.length; p++) {
      unique.add(parts[p]);
    }
  }
  return Array.from(unique).sort(compareGradeValues);
}

export function rowMatchesGrade(row: LibraryCell[], colIndex: number, selectedGrade: string): boolean {
  if (!selectedGrade || selectedGrade === ALL_GRADES_VALUE) return true;
  return splitGradeCell(row[colIndex]).includes(selectedGrade);
}

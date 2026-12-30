import React from 'react';
import { LibraryFilters, UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import styles from './libraryFilters.module.css';

interface LibraryFilterChipsProps {
  filters: LibraryFilters;
  gradeLabel?: string;
  showGrade?: boolean;
  showLevel?: boolean;
  showCourse?: boolean;
  searchTerm?: string;
  onClearGrade: () => void;
  onClearLevel?: () => void;
  onClearCourse: () => void;
  onClearSearch?: () => void;
  onClearHasDeck?: () => void;
  onClearAll: () => void;
}

export const LibraryFilterChips: React.FC<LibraryFilterChipsProps> = ({
  filters,
  gradeLabel = 'Grade',
  showGrade = true,
  showLevel = true,
  showCourse = true,
  searchTerm = '',
  onClearGrade,
  onClearLevel,
  onClearCourse,
  onClearSearch,
  onClearAll,
}) => {
  const trimmedSearch = searchTerm.trim();
  const activeGrade = showGrade ? filters.grade : '';
  const activeLevel = showLevel ? (filters.level || '') : '';
  const activeCourse = showCourse ? filters.course : '';
  const hasAnyChip = Boolean(activeGrade || activeLevel || activeCourse || trimmedSearch);
  if (!hasAnyChip) return null;

  const gradeText = activeGrade === UNASSIGNED_GRADE_VALUE ? 'Unassigned' : activeGrade;
  const levelText = activeLevel === UNASSIGNED_GRADE_VALUE ? 'Unassigned' : activeLevel;

  return (
    <div className={styles.chipsRow}>
      <div className={styles.chipsList}>
        {activeLevel && (
          <button type="button" className={styles.filterChip} onClick={onClearLevel}>
            <span>Level: {levelText}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        {activeGrade && (
          <button type="button" className={styles.filterChip} onClick={onClearGrade}>
            <span>{gradeLabel}: {gradeText}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        {activeCourse && (
          <button type="button" className={styles.filterChip} onClick={onClearCourse}>
            <span>Course: {activeCourse}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        {trimmedSearch && (
          <button type="button" className={styles.filterChip} onClick={onClearSearch}>
            <span>Search: {trimmedSearch}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        <button type="button" className={styles.clearAllBtn} onClick={onClearAll}>
          Clear all
        </button>
      </div>
    </div>
  );
};
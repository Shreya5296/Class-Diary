import React from 'react';
import { LibraryFilters, UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import styles from './libraryFilters.module.css';

interface LibraryFilterChipsProps {
  filters: LibraryFilters;
  gradeLabel?: string;
  onClearGrade: () => void;
  onClearCourse: () => void;
  onClearHasDeck: () => void;
  onClearAll: () => void;
}

export const LibraryFilterChips: React.FC<LibraryFilterChipsProps> = ({
  filters,
  gradeLabel = 'Grade',
  onClearGrade,
  onClearCourse,
  onClearHasDeck,
  onClearAll,
}) => {
  const hasAnyFilter = Boolean(filters.grade || filters.course || filters.hasDeck);
  if (!hasAnyFilter) return null;

  const gradeText = filters.grade === UNASSIGNED_GRADE_VALUE ? 'Unassigned' : filters.grade;

  return (
    <div className={styles.chipsRow}>
      <div className={styles.chipsList}>
        {filters.grade && (
          <button type="button" className={styles.filterChip} onClick={onClearGrade}>
            <span>{gradeLabel}: {gradeText}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        {filters.course && (
          <button type="button" className={styles.filterChip} onClick={onClearCourse}>
            <span>Course: {filters.course}</span>
            <span aria-hidden="true">×</span>
          </button>
        )}
        {filters.hasDeck && (
          <button type="button" className={styles.filterChip} onClick={onClearHasDeck}>
            <span>Has deck</span>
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
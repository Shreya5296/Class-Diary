import React from 'react';
import { LibraryFilters } from './libraryFilters';
import styles from './libraryFilters.module.css';

interface LibraryFilterChipsProps {
  filters: LibraryFilters;
  gradeLabel: string;
  filteredCount: number;
  totalCount: number;
  isLoading?: boolean;
  onClearGrade: () => void;
  onClearCourse: () => void;
  onClearHasDeck: () => void;
  onClearAll: () => void;
}

export const LibraryFilterChips: React.FC<LibraryFilterChipsProps> = ({
  filters,
  gradeLabel,
  filteredCount,
  totalCount,
  isLoading = false,
  onClearGrade,
  onClearCourse,
  onClearHasDeck,
  onClearAll,
}) => {
  const hasAnyFilter = Boolean(filters.grade || filters.course || filters.hasDeck);
  const countText = isLoading
    ? 'Loading…'
    : hasAnyFilter
      ? `${filteredCount.toLocaleString()} of ${totalCount.toLocaleString()} lessons`
      : `${totalCount.toLocaleString()} lessons`;

  return (
    <div className={styles.chipsRow}>
      <div className={styles.chipsList}>
        {filters.grade && (
          <button type="button" className={styles.filterChip} onClick={onClearGrade}>
            <span>{gradeLabel}: {filters.grade}</span>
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
        {hasAnyFilter && (
          <button type="button" className={styles.clearAllBtn} onClick={onClearAll}>
            Clear all
          </button>
        )}
      </div>
      <span className={styles.liveCount} role="status" aria-live="polite">
        {countText}
      </span>
    </div>
  );
};

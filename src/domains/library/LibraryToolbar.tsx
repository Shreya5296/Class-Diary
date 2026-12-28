import React from 'react';
import { ALL_GRADES_VALUE, GradeColumnInfo } from './libraryGradeFilter';
import styles from './libraryPage.module.css';

interface LibraryToolbarProps {
  searchInput: string;
  onSearchChange: (value: string) => void;
  showGradeFilter: boolean;
  gradeColumn: GradeColumnInfo | null;
  gradeOptions: string[];
  selectedGrade: string;
  onGradeChange: (value: string) => void;
}

export const LibraryToolbar: React.FC<LibraryToolbarProps> = ({
  searchInput,
  onSearchChange,
  showGradeFilter,
  gradeColumn,
  gradeOptions,
  selectedGrade,
  onGradeChange,
}) => {
  const showMinLengthHint = searchInput.trim().length === 1;

  return (
    <div className={styles.toolbarWrap}>
      <div className={styles.toolbar}>
        <div className={styles.searchGroup}>
          <label htmlFor="library-search-input" className={styles.visuallyHidden}>
            Search library
          </label>
          <input
            id="library-search-input"
            type="search"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search all tabs (min 2 characters)"
            className={styles.searchInput}
          />
        </div>

        {showGradeFilter && gradeColumn && (
          <div className={styles.filterGroup}>
            <label htmlFor="library-grade-filter" className={styles.filterLabel}>
              {gradeColumn.label}
            </label>
            <select
              id="library-grade-filter"
              value={selectedGrade}
              onChange={(e) => onGradeChange(e.target.value)}
              className={styles.filterSelect}
            >
              <option value={ALL_GRADES_VALUE}>All</option>
              {gradeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className={styles.searchHintSlot}>
        {showMinLengthHint && (
          <p className={styles.searchHint} role="status" aria-live="polite">
            Type at least 2 characters to search all tabs.
          </p>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import formStyles from '../../components/forms/forms.module.css';
import { LibraryFilterBar } from './LibraryFilterBar';
import { LibraryFilterChips } from './LibraryFilterChips';
import { EMPTY_LIBRARY_FILTERS, LibraryFilters } from './libraryFilters';
import { LibraryGradeColumn } from './libraryTypes';
import styles from './libraryPage.module.css';
import filterStyles from './libraryFilters.module.css';

interface LibraryToolbarProps {
  searchInput: string;
  onSearchChange: (value: string) => void;
  gradeColumn?: LibraryGradeColumn | null;
  gradeOptions?: string[];
  hasCourseColumn?: boolean;
  courseOptions?: string[];
  filters?: LibraryFilters;
  onGradeChange?: (value: string) => void;
  onCourseChange?: (value: string) => void;
  onHasDeckChange?: (hasDeck: boolean) => void;
  onClearAllFilters?: () => void;
  onAddSubject?: () => void;
  onAddCourse?: () => void;
  onAddLesson?: () => void;
  filteredCount?: number;
  totalCount?: number;
  isLoadingCount?: boolean;
  isSearchActive?: boolean;
}

const noop = () => {};

export const LibraryToolbar: React.FC<LibraryToolbarProps> = ({
  searchInput,
  onSearchChange,
  gradeColumn = null,
  gradeOptions = [],
  hasCourseColumn = false,
  courseOptions = [],
  filters = EMPTY_LIBRARY_FILTERS,
  onGradeChange = noop,
  onCourseChange = noop,
  onHasDeckChange = noop,
  onClearAllFilters = noop,
  onAddSubject,
  onAddCourse = noop,
  onAddLesson = noop,
  filteredCount = 0,
  totalCount = 0,
  isLoadingCount = false,
  isSearchActive = false,
}) => {
  const showMinLengthHint = searchInput.trim().length === 1;
  const activeSearchTerm = isSearchActive ? searchInput.trim() : '';
  const hasAnyFilter = Boolean(filters.grade || filters.course || filters.hasDeck);
  const isNarrowed = hasAnyFilter && filteredCount < totalCount;
  const countText = isLoadingCount
    ? 'Loading…'
    : isSearchActive
      ? `${totalCount.toLocaleString()} ${totalCount === 1 ? 'match' : 'matches'}`
      : isNarrowed
        ? `${filteredCount.toLocaleString()} of ${totalCount.toLocaleString()} lessons`
        : `${totalCount.toLocaleString()} lessons`;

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
            placeholder="Search all tabs"
            className={`${formStyles.input} ${styles.searchInput}`}
          />
        </div>

        <LibraryFilterBar
          gradeColumn={gradeColumn}
          gradeOptions={gradeOptions}
          hasCourseColumn={hasCourseColumn}
          courseOptions={courseOptions}
          filters={filters}
          onGradeChange={onGradeChange}
          onCourseChange={onCourseChange}
          onHasDeckChange={onHasDeckChange}
          onAddSubject={onAddSubject}
          onAddCourse={onAddCourse}
          onAddLesson={onAddLesson}
          liveCountNode={(
            <span className={filterStyles.liveCount} role="status" aria-live="polite">
              {countText}
            </span>
          )}
        />
      </div>

      {showMinLengthHint && (
        <div className={styles.searchHintSlot}>
          <p className={styles.searchHint} role="status" aria-live="polite">
            Type at least 2 characters to search all tabs.
          </p>
        </div>
      )}

      <LibraryFilterChips
        filters={filters}
        gradeLabel={gradeColumn?.label ?? 'Grade'}
        searchTerm={activeSearchTerm}
        onClearGrade={() => onGradeChange('')}
        onClearCourse={() => onCourseChange('')}
        onClearSearch={() => onSearchChange('')}
        onClearAll={() => {
          onClearAllFilters();
          if (activeSearchTerm) onSearchChange('');
        }}
      />
    </div>
  );
};
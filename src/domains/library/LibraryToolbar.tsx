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
  hasUnassignedGrade?: boolean;
  levelColumn?: LibraryGradeColumn | null;
  levelOptions?: string[];
  hasUnassignedLevel?: boolean;
  hasCourseColumn?: boolean;
  hasDeckColumn?: boolean;
  courseOptions?: string[];
  filters?: LibraryFilters;
  onGradeChange?: (value: string) => void;
  onLevelChange?: (value: string) => void;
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
  hasUnassignedGrade = false,
  levelColumn = null,
  levelOptions = [],
  hasUnassignedLevel = false,
  hasCourseColumn = false,
  hasDeckColumn = true,
  courseOptions = [],
  filters = EMPTY_LIBRARY_FILTERS,
  onGradeChange = noop,
  onLevelChange = noop,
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
  const hasAnyFilter = Boolean((gradeColumn && filters.grade) || (levelColumn && filters.level) || (hasCourseColumn && filters.course) || (hasDeckColumn && filters.hasDeck));
  const isNarrowed = (isSearchActive || hasAnyFilter) && filteredCount < totalCount;
  const countText = isLoadingCount
    ? 'Loading…'
    : isNarrowed
      ? `${filteredCount.toLocaleString()} of ${totalCount.toLocaleString()} lessons`
      : `${(isSearchActive ? filteredCount : totalCount).toLocaleString()} lessons`;

  const searchNode = (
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
  );

  return (
    <div className={styles.toolbarWrap}>
      <div className={styles.toolbar}>
        <LibraryFilterBar
          searchNode={searchNode}
          gradeColumn={gradeColumn}
          gradeOptions={gradeOptions}
          hasUnassignedGrade={hasUnassignedGrade}
          levelColumn={levelColumn}
          levelOptions={levelOptions}
          hasUnassignedLevel={hasUnassignedLevel}
          hasCourseColumn={hasCourseColumn}
          hasDeckColumn={hasDeckColumn}
          courseOptions={courseOptions}
          filters={filters}
          onGradeChange={onGradeChange}
          onLevelChange={onLevelChange}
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
        showGrade={Boolean(gradeColumn)}
        showLevel={Boolean(levelColumn)}
        showCourse={hasCourseColumn}
        searchTerm={activeSearchTerm}
        onClearGrade={() => onGradeChange('')}
        onClearLevel={() => onLevelChange('')}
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
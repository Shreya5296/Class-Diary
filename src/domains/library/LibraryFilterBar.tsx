import React, { useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { LibraryFilterSelects } from './LibraryFilterSelects';
import { LibraryFilters } from './libraryFilters';
import { LibraryGradeColumn } from './libraryTypes';
import styles from './libraryFilters.module.css';

interface LibraryFilterBarProps {
  gradeColumn: LibraryGradeColumn | null;
  gradeOptions: string[];
  hasUnassignedGrade?: boolean;
  levelColumn?: LibraryGradeColumn | null;
  levelOptions?: string[];
  hasUnassignedLevel?: boolean;
  hasCourseColumn: boolean;
  hasDeckColumn?: boolean;
  courseOptions: string[];
  filters: LibraryFilters;
  onGradeChange: (grade: string) => void;
  onLevelChange?: (level: string) => void;
  onCourseChange: (course: string) => void;
  onHasDeckChange: (hasDeck: boolean) => void;
  onAddSubject?: () => void;
  onAddCourse: () => void;
  onAddLesson: () => void;
  liveCountNode?: React.ReactNode;
  searchNode?: React.ReactNode;
}

export const LibraryFilterBar: React.FC<LibraryFilterBarProps> = ({
  gradeColumn,
  gradeOptions,
  hasUnassignedGrade = false,
  levelColumn = null,
  levelOptions = [],
  hasUnassignedLevel = false,
  hasCourseColumn,
  hasDeckColumn = true,
  courseOptions,
  filters,
  onGradeChange,
  onLevelChange = () => {},
  onCourseChange,
  onHasDeckChange,
  onAddSubject,
  onAddCourse,
  onAddLesson,
  liveCountNode,
  searchNode,
}) => {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const gradeLabel = gradeColumn?.label ?? 'Grade';
  const showLevel = Boolean(levelColumn && (levelOptions.length > 0 || hasUnassignedLevel));
  const showGrade = Boolean(gradeColumn && (gradeOptions.length > 0 || hasUnassignedGrade));
  const showCourse = Boolean(hasCourseColumn && courseOptions.length > 0);
  const hasAnyFilterControl = showLevel || showGrade || showCourse || hasDeckColumn;
  const activeFilterCount =
    (showLevel && filters.level ? 1 : 0) +
    (showGrade && filters.grade ? 1 : 0) +
    (showCourse && filters.course ? 1 : 0) +
    (hasDeckColumn && filters.hasDeck ? 1 : 0);

  return (
    <>
      <div className={styles.topRow}>
        <div className={styles.discoveryRow}>
          {searchNode}
          <LibraryFilterSelects
            showLevel={showLevel}
            levelOptions={levelOptions}
            hasUnassignedLevel={hasUnassignedLevel}
            levelValue={filters.level || ''}
            onLevelChange={onLevelChange}
            showGrade={showGrade}
            gradeLabel={gradeLabel}
            gradeOptions={gradeOptions}
            hasUnassignedGrade={hasUnassignedGrade}
            gradeValue={filters.grade}
            onGradeChange={onGradeChange}
            showCourse={showCourse}
            courseOptions={courseOptions}
            courseValue={filters.course}
            onCourseChange={onCourseChange}
            mobileOpen={mobileFiltersOpen}
          />
        </div>
        <div className={styles.managementRow}>
          {hasAnyFilterControl && (
            <button
              type="button"
              className={styles.mobileFilterToggle}
              aria-expanded={mobileFiltersOpen}
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
            </button>
          )}
          <div className={styles.filterActions}>
            {onAddSubject && <Button variant="outline" onClick={onAddSubject}>+ Add subject</Button>}
            {hasCourseColumn && <Button variant="outline" onClick={onAddCourse}>+ Add course</Button>}
            <Button variant="primary" onClick={onAddLesson}>+ Add lesson</Button>
          </div>
          {liveCountNode}
        </div>
      </div>
      {hasDeckColumn && (
        <div className={`${styles.deckRow} ${mobileFiltersOpen ? styles.mobileFiltersVisible : ''}`.trim()}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={filters.hasDeck}
              onChange={(e) => onHasDeckChange(e.target.checked)}
              className={styles.checkboxInput}
            />
            <span>Has deck</span>
          </label>
        </div>
      )}
    </>
  );
};

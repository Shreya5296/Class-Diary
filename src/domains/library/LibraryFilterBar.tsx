import React from 'react';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import { LibraryCourseCombobox } from './LibraryCourseCombobox';
import { LibraryFilters } from './libraryFilters';
import { LibraryGradeColumn } from './libraryTypes';
import styles from './libraryFilters.module.css';

const COMBOBOX_THRESHOLD = 50;

interface LibraryFilterBarProps {
  gradeColumn: LibraryGradeColumn | null;
  gradeOptions: string[];
  hasCourseColumn: boolean;
  courseOptions: string[];
  filters: LibraryFilters;
  onGradeChange: (grade: string) => void;
  onCourseChange: (course: string) => void;
  onHasDeckChange: (hasDeck: boolean) => void;
  onAddCourse: () => void;
  onAddLesson: () => void;
}

export const LibraryFilterBar: React.FC<LibraryFilterBarProps> = ({
  gradeColumn,
  gradeOptions,
  hasCourseColumn,
  courseOptions,
  filters,
  onGradeChange,
  onCourseChange,
  onHasDeckChange,
  onAddCourse,
  onAddLesson,
}) => {
  return (
    <>
      {gradeColumn && (
        <div className={styles.filterGroup}>
          <label htmlFor="library-grade-filter" className={styles.visuallyHidden}>
            Level
          </label>
          <select
            id="library-grade-filter"
            value={filters.grade}
            onChange={(e) => onGradeChange(e.target.value)}
            className={`${formStyles.select} ${styles.filterSelect}`}
          >
            <option value="">All levels</option>
            {gradeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      )}

      {hasCourseColumn && (
        <div className={styles.filterGroup}>
          {courseOptions.length > COMBOBOX_THRESHOLD ? (
            <LibraryCourseCombobox options={courseOptions} value={filters.course} onChange={onCourseChange} />
          ) : (
            <>
              <label htmlFor="library-course-filter" className={styles.visuallyHidden}>
                Course
              </label>
              <select
                id="library-course-filter"
                value={filters.course}
                onChange={(e) => onCourseChange(e.target.value)}
                className={`${formStyles.select} ${styles.filterSelect}`}
              >
                <option value="">All courses</option>
                {courseOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      )}

      <label className={styles.checkboxLabel}>
        <input
          type="checkbox"
          checked={filters.hasDeck}
          onChange={(e) => onHasDeckChange(e.target.checked)}
          className={styles.checkboxInput}
        />
        <span>Has deck</span>
      </label>

      <div className={styles.filterActions}>
        {hasCourseColumn && (
          <Button variant="outline" size="sm" onClick={onAddCourse}>
            + Add course
          </Button>
        )}
        <Button variant="primary" size="sm" onClick={onAddLesson}>
          + Add lesson
        </Button>
      </div>
    </>
  );
};
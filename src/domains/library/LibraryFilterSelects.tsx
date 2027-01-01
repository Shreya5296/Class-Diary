import React from 'react';
import formStyles from '../../components/forms/forms.module.css';
import { LibraryCourseCombobox } from './LibraryCourseCombobox';
import { UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import styles from './libraryFilters.module.css';

const COMBOBOX_THRESHOLD = 50;

interface LibraryFilterSelectsProps {
  showLevel: boolean;
  levelOptions: string[];
  hasUnassignedLevel: boolean;
  levelValue: string;
  onLevelChange: (level: string) => void;
  showGrade: boolean;
  gradeLabel: string;
  gradeOptions: string[];
  hasUnassignedGrade: boolean;
  gradeValue: string;
  onGradeChange: (grade: string) => void;
  showCourse: boolean;
  courseOptions: string[];
  courseValue: string;
  onCourseChange: (course: string) => void;
  mobileOpen: boolean;
}

export const LibraryFilterSelects: React.FC<LibraryFilterSelectsProps> = ({
  showLevel, levelOptions, hasUnassignedLevel, levelValue, onLevelChange,
  showGrade, gradeLabel, gradeOptions, hasUnassignedGrade, gradeValue, onGradeChange,
  showCourse, courseOptions, courseValue, onCourseChange, mobileOpen,
}) => (
  <div className={`${styles.filterSelectsGroup} ${mobileOpen ? styles.mobileFiltersVisible : ''}`.trim()}>
    {showLevel && (
      <div className={styles.filterGroup}>
        <label htmlFor="library-level-filter" className={styles.visuallyHidden}>Level</label>
        <select
          id="library-level-filter"
          value={levelValue}
          onChange={(e) => onLevelChange(e.target.value)}
          className={`${formStyles.select} ${styles.filterSelect}`}
        >
          <option value="">All levels</option>
          {levelOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          {hasUnassignedLevel && <option value={UNASSIGNED_GRADE_VALUE}>Unassigned</option>}
        </select>
      </div>
    )}
    {showGrade && (
      <div className={styles.filterGroup}>
        <label htmlFor="library-grade-filter" className={styles.visuallyHidden}>{gradeLabel}</label>
        <select
          id="library-grade-filter"
          value={gradeValue}
          onChange={(e) => onGradeChange(e.target.value)}
          className={`${formStyles.select} ${styles.filterSelect}`}
        >
          <option value="">All grades</option>
          {gradeOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
          {hasUnassignedGrade && <option value={UNASSIGNED_GRADE_VALUE}>Unassigned</option>}
        </select>
      </div>
    )}
    {showCourse && (
      <div className={styles.filterGroup}>
        {courseOptions.length > COMBOBOX_THRESHOLD ? (
          <LibraryCourseCombobox options={courseOptions} value={courseValue} onChange={onCourseChange} />
        ) : (
          <>
            <label htmlFor="library-course-filter" className={styles.visuallyHidden}>Course</label>
            <select
              id="library-course-filter"
              value={courseValue}
              onChange={(e) => onCourseChange(e.target.value)}
              className={`${formStyles.select} ${styles.filterSelect}`}
            >
              <option value="">All courses</option>
              {courseOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
            </select>
          </>
        )}
      </div>
    )}
  </div>
);

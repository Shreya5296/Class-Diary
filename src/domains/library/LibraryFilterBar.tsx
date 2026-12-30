import React from 'react';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import { LibraryCourseCombobox } from './LibraryCourseCombobox';
import { LibraryFilters, UNASSIGNED_GRADE_VALUE } from './libraryFilters';
import { LibraryGradeColumn } from './libraryTypes';
import styles from './libraryFilters.module.css';

const COMBOBOX_THRESHOLD = 50;

interface LibraryFilterBarProps {
  gradeColumn: LibraryGradeColumn | null;
  gradeOptions: string[];
  hasUnassignedGrade?: boolean;
  levelColumn?: LibraryGradeColumn | null;
  levelOptions?: string[];
  hasUnassignedLevel?: boolean;
  hasCourseColumn: boolean;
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
  const gradeLabel = gradeColumn?.label ?? 'Grade';

  return (
    <>
      <div className={styles.topRow}>
        <div className={styles.discoveryRow}>
          {searchNode}
          <div className={styles.filterGroup}>
            <label htmlFor="library-level-filter" className={styles.visuallyHidden}>Level</label>
            <select
              id="library-level-filter"
              value={levelColumn ? (filters.level || '') : ''}
              disabled={!levelColumn}
              onChange={(e) => onLevelChange(e.target.value)}
              className={`${formStyles.select} ${styles.filterSelect}`}
            >
              <option value="">All levels</option>
              {levelColumn && levelOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              {levelColumn && hasUnassignedLevel && <option value={UNASSIGNED_GRADE_VALUE}>Unassigned</option>}
            </select>
          </div>
          <div className={styles.filterGroup}>
            <label htmlFor="library-grade-filter" className={styles.visuallyHidden}>{gradeLabel}</label>
            <select
              id="library-grade-filter"
              value={gradeColumn ? filters.grade : ''}
              disabled={!gradeColumn}
              onChange={(e) => onGradeChange(e.target.value)}
              className={`${formStyles.select} ${styles.filterSelect}`}
            >
              <option value="">All grades</option>
              {gradeColumn && gradeOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              {gradeColumn && hasUnassignedGrade && <option value={UNASSIGNED_GRADE_VALUE}>Unassigned</option>}
            </select>
          </div>
          <div className={styles.filterGroup}>
            {hasCourseColumn && courseOptions.length > COMBOBOX_THRESHOLD ? (
              <LibraryCourseCombobox options={courseOptions} value={filters.course} onChange={onCourseChange} />
            ) : (
              <>
                <label htmlFor="library-course-filter" className={styles.visuallyHidden}>Course</label>
                <select
                  id="library-course-filter"
                  value={hasCourseColumn ? filters.course : ''}
                  disabled={!hasCourseColumn}
                  onChange={(e) => onCourseChange(e.target.value)}
                  className={`${formStyles.select} ${styles.filterSelect}`}
                >
                  <option value="">All courses</option>
                  {hasCourseColumn && courseOptions.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </>
            )}
          </div>
        </div>
        <div className={styles.managementRow}>
          <div className={styles.filterActions}>
            {onAddSubject && <Button variant="outline" onClick={onAddSubject}>+ Add subject</Button>}
            <Button variant="outline" disabled={!hasCourseColumn} onClick={onAddCourse}>+ Add course</Button>
            <Button variant="primary" onClick={onAddLesson}>+ Add lesson</Button>
          </div>
          {liveCountNode}
        </div>
      </div>
      <div className={styles.deckRow}>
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
    </>
  );
};

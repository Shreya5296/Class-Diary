import React from 'react';
import styles from './activeStudentsCard.module.css';
import { DashboardOverviewData } from './dashboardTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { StudentsIcon } from '../../components/icons/NavIcons';
import { computeActiveStudentsRatio } from './activeStudentsRatio';

interface ActiveStudentsCardProps {
  overview: DashboardOverviewData;
  students?: Student[];
  packages?: Package[];
  classes?: ClassSession[];
  loading?: boolean;
}

const CIRCUMFERENCE = 163.36;

export const ActiveStudentsCard: React.FC<ActiveStudentsCardProps> = ({
  overview,
  students,
  packages,
  classes,
  loading = false,
}) => {
  const isDataLoading = loading || students === undefined;
  const { active: activeStudents, denominator, hold: holdStudents, pct } = isDataLoading
    ? { active: 0, denominator: 0, hold: 0, pct: 0 }
    : computeActiveStudentsRatio(students!, overview.activeStudentsCount, packages, classes);

  const strokeOffset = isDataLoading || denominator === 0
    ? CIRCUMFERENCE
    : Math.max(0, CIRCUMFERENCE - (CIRCUMFERENCE * pct) / 100);

  const subtextMsg = students?.length === 0
    ? 'No students yet'
    : holdStudents > 0 && denominator === 0
    ? 'All students are on hold'
    : `${activeStudents.toLocaleString()} active of ${denominator.toLocaleString()} ${denominator === 1 ? 'student' : 'students'}`;

  return (
    <div className={styles.featuredCard} data-glass-card="true" data-card-tint="gold">
      <div className={styles.featuredHeader}>
        <span className={styles.featuredLabel}>Active Students</span>
        <div className={styles.featuredIconWrapper}><StudentsIcon size={16} /></div>
      </div>

      <div className={styles.featuredBody}>
        <div className={styles.featuredMetricGroup}>
          {isDataLoading ? (
            <div className={styles.skeletonFeaturedRatio} aria-label="Loading student ratio" />
          ) : (
            <div className={styles.ratioValueWrapper}>
              <span className={styles.featuredValue}>{activeStudents.toLocaleString()}</span>
              <span className={styles.featuredTotal}>/ {denominator.toLocaleString()}</span>
              {holdStudents > 0 && (
                <p data-testid="active-students-hold-count" className={styles.holdSubtext}>
                  {holdStudents.toLocaleString()} on hold
                </p>
              )}
            </div>
          )}
          {!isDataLoading && subtextMsg && <p className={styles.featuredSubtext}>{subtextMsg}</p>}
        </div>

        <div className={styles.ringWrapper} aria-hidden="true">
          <svg className={styles.ringSvg} width="64" height="64" viewBox="0 0 64 64">
            <circle className={styles.ringBg} cx="32" cy="32" r="26" />
            <circle
              className={styles.ringFill}
              cx="32"
              cy="32"
              r="26"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeOffset}
            />
          </svg>
          <span className={styles.ringText}>{isDataLoading ? '—' : `${pct}%`}</span>
        </div>
      </div>
    </div>
  );
};

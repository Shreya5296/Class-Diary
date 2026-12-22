import React from 'react';
import styles from './dashboardSummary.module.css';
import { DashboardOverviewData } from './dashboardTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { DashboardWelcomePanel } from './DashboardWelcomePanel';
import { ActiveStudentsCard } from './ActiveStudentsCard';

interface DashboardSummaryProps {
  overview: DashboardOverviewData;
  students?: Student[];
  packages?: Package[];
  classes?: ClassSession[];
  loading?: boolean;
}

export const DashboardSummary: React.FC<DashboardSummaryProps> = ({
  overview,
  students,
  packages,
  classes,
  loading = false,
}) => {
  return (
    <section className={styles.container} aria-label="Welcome and Student Overview">
      <DashboardWelcomePanel />
      <ActiveStudentsCard overview={overview} students={students} packages={packages} classes={classes} loading={loading} />
    </section>
  );
};

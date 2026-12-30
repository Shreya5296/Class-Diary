import React from 'react';
import styles from './dashboardSummary.module.css';
import { DashboardOverviewData } from './dashboardTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { DashboardWelcomePanel } from './DashboardWelcomePanel';
import { ActiveStudentsCard } from './ActiveStudentsCard';
import { ActualEarningsCard } from '../finances/ActualEarningsCard';
import { Payment } from '../payments/paymentTypes';

interface DashboardSummaryProps {
  overview: DashboardOverviewData;
  students?: Student[];
  packages?: Package[];
  payments?: Payment[];
  classes?: ClassSession[];
  token?: string | null;
  loading?: boolean;
}

export const DashboardSummary: React.FC<DashboardSummaryProps> = ({
  overview,
  students,
  packages,
  payments,
  classes,
  token,
  loading = false,
}) => {
  return (
    <section className={styles.container} aria-label="Welcome and Student Overview">
      <DashboardWelcomePanel />
      <ActiveStudentsCard overview={overview} students={students} packages={packages} classes={classes} loading={loading} />
      <ActualEarningsCard token={token} classes={classes} packages={packages} payments={payments} />
    </section>
  );
};

import React from 'react';
import { StudentPortalSummary } from './studentPortalTypes';
import { formatDate } from '../../lib/dateFormat';
import styles from './studentPortal.module.css';
import pStyles from './studentPortalProfile.module.css';

interface StudentPortalPackagesCardProps {
  summary: StudentPortalSummary;
}

export const StudentPortalPackagesCard: React.FC<StudentPortalPackagesCardProps> = ({ summary }) => {
  const planDisplay = summary.plan_type
    ? `${summary.plan_type}${summary.class_duration ? ` (${summary.class_duration} min)` : ''}`
    : summary.class_duration
    ? `${summary.class_duration} min`
    : '—';

  const pkgDetails: Array<{ label: string; value: string | number }> = [
    { label: 'Plan', value: planDisplay },
    { label: 'Package Start', value: summary.package_start_date ? formatDate(summary.package_start_date) : '—' },
    { label: 'Package End', value: summary.package_end_date ? formatDate(summary.package_end_date) : '—' },
    { label: 'Next Due Date', value: summary.next_due_date ? formatDate(summary.next_due_date) : '—' },
    { label: 'Classes Purchased', value: summary.total_purchased },
    { label: 'Classes Consumed', value: summary.total_consumed },
    { label: 'Classes Remaining', value: summary.classes_remaining },
  ];

  return (
    <section className={styles.card} aria-label="Package Details" data-doodle-avoid="true">
      <h2 className={styles.cardTitle}>Package Details</h2>
      <div className={pStyles.detailGrid}>
        {pkgDetails.map((item) => (
          <div key={item.label} className={pStyles.fieldCell}>
            <span className={pStyles.fieldLabel}>{item.label}</span>
            <strong className={pStyles.fieldValue}>{item.value}</strong>
          </div>
        ))}
      </div>
    </section>
  );
};

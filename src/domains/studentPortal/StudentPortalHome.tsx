import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { StudentWelcomeCard } from './StudentWelcomeCard';
import { StudentPortalClassesCard } from './StudentPortalClassesCard';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import styles from './studentPortal.module.css';

interface StudentPortalHomeProps {
  data: StudentPortalData;
  onViewAllClasses?: () => void;
}

export const StudentPortalHome: React.FC<StudentPortalHomeProps> = ({ data, onViewAllClasses }) => {
  const primaryBalance = data.balances?.[0];

  return (
    <div className={styles.homeGrid}>
      <div className={styles.homeLeftCol}>
        <StudentWelcomeCard studentName={data.student.student_name} />

        <section className={styles.card} aria-label="Student Details" data-doodle-avoid="true">
          <h2 className={styles.cardTitle}>My Details</h2>
          <div className={styles.row}><span className={styles.label}>Name</span><span className={`${styles.strong} ${styles.rowValue}`}>{data.student.student_name}</span></div>
          <div className={styles.row}><span className={styles.label}>Subject</span><span className={`${styles.strong} ${styles.rowValue}`}>{formatStudentSubjects(data.student.subject) || '—'}</span></div>
        </section>

        <section className={styles.card} aria-label="Package Summary" data-doodle-avoid="true">
          <h2 className={styles.cardTitle}>Package &amp; Classes</h2>
          <div className={styles.row}><span className={styles.label}>Classes Consumed</span><span className={styles.strong}>{data.summary.total_consumed} of {data.summary.total_purchased}</span></div>
          <div className={styles.row}>
            <span className={styles.label}>Classes Remaining</span>
            <span className={data.summary.classes_remaining > 0 ? styles.okText : styles.warnText}>{data.summary.classes_remaining}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Package Start</span>
            <span className={styles.strong}>{data.summary.package_start_date ? formatDate(data.summary.package_start_date) : '—'}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Package End</span>
            <span className={styles.strong}>{data.summary.package_end_date ? formatDate(data.summary.package_end_date) : '—'}</span>
          </div>
        </section>

        <section className={styles.card} aria-label="Payments and Balance" data-doodle-avoid="true">
          <h2 className={styles.cardTitle}>Payments &amp; Balance</h2>
          {primaryBalance ? (
            <>
              <div className={styles.row}><span className={styles.label}>Total Paid</span><span className={styles.okText}>{formatCurrency(primaryBalance.totalPaid, true, primaryBalance.currency)}</span></div>
              <div className={styles.row}>
                <span className={styles.label}>Outstanding Balance</span>
                <span className={primaryBalance.outstanding > 0 ? styles.warnText : styles.okText}>{formatCurrency(primaryBalance.outstanding, true, primaryBalance.currency)}</span>
              </div>
            </>
          ) : (
            <div className={styles.label}>No balance records yet.</div>
          )}
        </section>
      </div>

      <div className={styles.homeRightCol}>
        <StudentPortalClassesCard
          upcomingClasses={data.upcomingClasses}
          pastClasses={data.pastClasses}
          meetingLink={data.student.primary_meeting_link}
          maxRows={4}
          onViewAll={onViewAllClasses}
        />
      </div>
    </div>
  );
};

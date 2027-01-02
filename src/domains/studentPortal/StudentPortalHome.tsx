import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import styles from './studentPortal.module.css';

interface StudentPortalHomeProps {
  data: StudentPortalData;
}

export const StudentPortalHome: React.FC<StudentPortalHomeProps> = ({ data }) => {
  const nextClass = data.upcomingClasses[0] || null;
  const primaryBalance = data.balances?.[0];
  const subjectText = formatStudentSubjects(data.student.subject) || '—';

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Next Class">
        <h2 className={styles.cardTitle}>Next Class</h2>
        {nextClass ? (
          <div className={styles.nextGrid}>
            <div className={styles.row}>
              <span className={styles.label}>Date</span>
              <span className={styles.strong}>{nextClass.schedule_date ? formatDate(nextClass.schedule_date) : '—'}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Time</span>
              <span className={styles.strong}>{nextClass.schedule_time ? formatTimeTo12Hour(nextClass.schedule_time) : '—'}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Duration</span>
              <span className={styles.strong}>{nextClass.duration_minutes || 60} min</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Subject</span>
              <span className={styles.strong}>{subjectText}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Classes Left</span>
              <span className={data.summary.classes_remaining > 0 ? styles.okText : styles.warnText}>
                {data.summary.classes_remaining}
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.label}>No upcoming classes scheduled.</div>
        )}
      </section>

      <div className={styles.statGrid}>
        <section className={styles.card} aria-label="Classes Consumed">
          <div className={styles.label}>Classes Consumed</div>
          <div className={styles.statValue}>{data.summary.total_consumed}</div>
          <div className={styles.label}>of {data.summary.total_purchased} purchased</div>
        </section>
        <section className={styles.card} aria-label="Classes Remaining">
          <div className={styles.label}>Classes Remaining</div>
          <div className={data.summary.classes_remaining > 0 ? styles.statOk : styles.statWarn}>
            {data.summary.classes_remaining}
          </div>
        </section>
        <section className={styles.card} aria-label="Outstanding Balance">
          <div className={styles.label}>Outstanding Balance</div>
          <div className={primaryBalance && primaryBalance.outstanding > 0 ? styles.statWarn : styles.statOk}>
            {primaryBalance ? formatCurrency(primaryBalance.outstanding, true, primaryBalance.currency) : '—'}
          </div>
        </section>
      </div>

      <section className={styles.card} aria-label="Student Details">
        <h2 className={styles.cardTitle}>My Details</h2>
        <div className={styles.row}><span className={styles.label}>Name</span><span className={styles.strong}>{data.student.student_name}</span></div>
        <div className={styles.row}><span className={styles.label}>Subject</span><span className={styles.strong}>{subjectText}</span></div>
        <div className={styles.row}><span className={styles.label}>Status</span><span className={styles.strong}>{data.student.status}</span></div>
        <div className={styles.row}>
          <span className={styles.label}>Meeting Link</span>
          {data.student.primary_meeting_link
            ? <MeetingLinkButton url={data.student.primary_meeting_link} compact />
            : <span className={styles.label}>Not configured</span>}
        </div>
      </section>
    </div>
  );
};

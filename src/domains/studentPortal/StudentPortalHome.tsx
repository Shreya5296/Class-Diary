import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { StudentWelcomeCard } from './StudentWelcomeCard';
import { StudentPortalClassesCard } from './StudentPortalClassesCard';
import { Button } from '../../components/buttons/Button';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { isValidHttpOrHttpsUrl } from '../../lib/urlSafety';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import { formatNextClassDate, getTodayIstIso } from './studentPortalDateFormat';
import styles from './studentPortal.module.css';

interface StudentPortalHomeProps {
  data: StudentPortalData;
  onViewAllClasses?: () => void;
  onViewPaymentHistory?: () => void;
}

export const StudentPortalHome: React.FC<StudentPortalHomeProps> = ({ data, onViewAllClasses, onViewPaymentHistory }) => {
  const primaryBalance = data.balances?.[0];
  const todayIso = getTodayIstIso();
  const hasClassToday = [...data.upcomingClasses, ...data.pastClasses].some((c) => c.schedule_date === todayIso);
  const nextClass = data.upcomingClasses.find((c) => c.session_status === 'SCHEDULED' || c.attendance_status === 'NOT_MARKED') || data.upcomingClasses[0];
  const trimmedUrl = String(data.student.primary_meeting_link || '').trim();
  const hasValidLink = Boolean(trimmedUrl) && isValidHttpOrHttpsUrl(trimmedUrl);

  const purchased = Number(data.summary.total_purchased) || 0;
  const consumed = Number(data.summary.total_consumed) || 0;
  const remaining = Math.max(0, Number(data.summary.classes_remaining) || 0);
  const progressPct = purchased > 0 ? Math.min(100, Math.round((consumed / purchased) * 100)) : 0;

  return (
    <div className={styles.homeGrid}>
      <div className={styles.homeLeftCol}>
        <StudentWelcomeCard studentName={data.student.student_name} />

        {!hasClassToday && (
          <div className={styles.todayStatusLine} data-doodle-avoid="true">
            No class scheduled for today
          </div>
        )}

        {nextClass && (
          <div className={styles.nextClassBanner} data-doodle-avoid="true">
            <span className={styles.nextClassText}>
              Next class: <strong>{formatNextClassDate(nextClass.schedule_date)}{nextClass.schedule_time ? ` - ${formatTimeTo12Hour(nextClass.schedule_time)}` : ''}</strong>
            </span>
            {hasValidLink ? (
              <Button variant="primary" size="sm" href={trimmedUrl} target="_blank" rel="noopener noreferrer">
                Join Class ↗
              </Button>
            ) : (
              <Button variant="primary" size="sm" disabled title="No meeting link">
                Join Class
              </Button>
            )}
          </div>
        )}

        <section className={styles.card} aria-label="Package Summary" data-doodle-avoid="true">
          <h2 className={styles.cardTitle}>Package &amp; Classes</h2>
          <div className={styles.row}><span className={styles.label}>Subject</span><span className={`${styles.strong} ${styles.rowValue}`}>{formatStudentSubjects(data.student.subject) || '—'}</span></div>
          <div className={styles.row}>
            <span className={styles.label}>Package Start</span>
            <span className={styles.strong}>{data.summary.package_start_date ? formatDate(data.summary.package_start_date) : '—'}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Package End</span>
            <span className={styles.strong}>{data.summary.package_end_date ? formatDate(data.summary.package_end_date) : '—'}</span>
          </div>
          <div className={styles.row}><span className={styles.label}>Classes consumed</span><span className={styles.strong}>{consumed} of {purchased}</span></div>
          <div className={styles.row}>
            <span className={styles.label}>Classes remaining</span>
            <span className={remaining > 0 ? styles.okText : styles.warnText}>{remaining}</span>
          </div>
          <div className={styles.progressWrap}>
            <div className={styles.progressTrack} role="progressbar" aria-valuenow={consumed} aria-valuemin={0} aria-valuemax={purchased} aria-label="Classes progress">
              <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
            </div>
            <span className={styles.progressText}>{consumed} of {purchased} done - {remaining} left</span>
          </div>
        </section>

        <section className={styles.card} aria-label="Payments and Balance" data-doodle-avoid="true">
          <div className={styles.cardHeaderRow}>
            <h2 className={styles.cardTitle}>Payments &amp; Balance</h2>
            {onViewPaymentHistory && (
              <button type="button" className={styles.viewAllLink} onClick={onViewPaymentHistory}>
                View Payment History
              </button>
            )}
          </div>
          {primaryBalance ? (
            <>
              <div className={styles.row}><span className={styles.label}>Total Paid</span><span className={styles.okText}>{formatCurrency(primaryBalance.totalPaid, true, primaryBalance.currency)}</span></div>
              <div className={styles.row}>
                <span className={styles.label}>Outstanding Balance</span>
                <span className={primaryBalance.outstanding > 0 ? styles.warnText : styles.okText}>
                  {primaryBalance.outstanding > 0 ? formatCurrency(primaryBalance.outstanding, true, primaryBalance.currency) : 'NIL'}
                </span>
              </div>
            </>
          ) : (
            <div className={styles.label}>No balance records yet.</div>
          )}
          {data.summary.next_due_date && (
            <div className={styles.row}>
              <span className={styles.label}>Next payment due {formatDate(data.summary.next_due_date)}</span>
            </div>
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

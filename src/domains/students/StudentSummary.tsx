import React from 'react';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import { formatStatusBadge } from '../../lib/textFormat';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { PageCard } from '../../components/layout/PageCard';
import { SkeletonCard } from '../../components/feedback/Skeleton';
import { formatStudentSubjects } from './studentSubjectFormat';
import styles from './studentsPage.module.css';
import ctrlStyles from './studentControls.module.css';

interface StudentSummaryProps {
  student?: Student | null;
  loading?: boolean;
}

export const StudentSummary: React.FC<StudentSummaryProps> = ({ student, loading = false }) => {
  if (loading && !student?.student_id) {
    return <SkeletonCard height="160px" />;
  }
  if (!student) return null;
  const badge = formatStatusBadge(student.status);
  const name = student.student_name || student.full_name || 'Unnamed Student';
  const initial = name.charAt(0).toUpperCase();
  const badgeCls = badge.tone === 'success'
    ? styles.statusSuccess
    : badge.tone === 'warning'
    ? styles.statusWarning
    : styles.statusNeutral;

  return (
    <PageCard padding="lg" className={styles.summaryCard}>
      <div className={styles.summaryTop}>
        <div className={styles.summaryIdentity}>
          <div className={styles.summaryAvatar}>{initial}</div>
          <div className={styles.fieldCell}>
            <h2 className={styles.summaryName}>{name}</h2>
            <span className={styles.summaryId}>
              Student ID: <code>{formatDisplayStudentId(student.student_id)}</code>
            </span>
          </div>
        </div>

        <div className={styles.profileActions}>
          <span data-testid="student-status-badge" className={`${styles.statusBadge} ${badgeCls}`}>
            {badge.label}
          </span>
        </div>
      </div>

      <div className={styles.summaryGrid}>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Subject / Curriculum</span>
          <strong className={`${styles.fieldValue} ${ctrlStyles.wrapAnywhere}`}>
            {formatStudentSubjects(student.subject)}
          </strong>
        </div>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Student Email</span>
          <strong className={`${styles.fieldValue} ${ctrlStyles.wrapBreakWord}`}>
            {student.student_email || '—'}
          </strong>
        </div>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Parent / Guardian</span>
          <strong className={`${styles.fieldValue} ${ctrlStyles.wrapAnywhere}`}>
            {student.parent_name || '—'} {student.parent_phone ? `(${student.parent_phone})` : ''}
          </strong>
        </div>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Parent Email</span>
          <strong className={`${styles.fieldValue} ${ctrlStyles.wrapBreakWord}`}>
            {student.parent_email || student.email || '—'}
          </strong>
        </div>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Password</span>
          <strong className={styles.fieldValue}>
            {student.has_password ? 'Password: Set' : 'Password: Not set'}
          </strong>
        </div>
        <div className={styles.fieldCell}>
          <span className={styles.fieldLabel}>Primary Meeting Link</span>
          {student.primary_meeting_link ? (
            <div className={styles.linkWrap}>
              <MeetingLinkButton url={student.primary_meeting_link} compact />
            </div>
          ) : (
            <span className={styles.mutedItalic}>None</span>
          )}
        </div>
      </div>
    </PageCard>
  );
};

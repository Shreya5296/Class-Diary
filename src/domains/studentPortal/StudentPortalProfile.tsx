import React, { useEffect, useRef } from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { StudentPortalPackagesCard } from './StudentPortalPackagesCard';
import { StudentChangePasswordCard } from './StudentChangePasswordCard';
import { extractInitials } from '../../auth/userProfileStorage';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatStatusBadge } from '../../lib/textFormat';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import styles from './studentPortal.module.css';
import pStyles from './studentPortalProfile.module.css';

interface StudentPortalProfileProps {
  data: StudentPortalData;
  scrollToPayments?: boolean;
  onScrolledToPayments?: () => void;
}

export const StudentPortalProfile: React.FC<StudentPortalProfileProps> = ({
  data,
  scrollToPayments = false,
  onScrolledToPayments,
}) => {
  const paymentsRef = useRef<HTMLElement | null>(null);
  const { student, summary, balances, payments } = data;
  const primaryBalance = balances?.[0];

  useEffect(() => {
    if (!scrollToPayments) return;
    paymentsRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    onScrolledToPayments?.();
  }, [scrollToPayments, onScrolledToPayments]);

  const badge = formatStatusBadge(student.status);
  const badgeCls =
    badge.tone === 'success'
      ? pStyles.statusSuccess
      : badge.tone === 'warning'
      ? pStyles.statusWarning
      : pStyles.statusNeutral;

  const scheduleDisplay = student.class_schedule || student.schedule || student.schedule_summary || '';
  const subjectDisplay = formatStudentSubjects(student.subject);
  const normalizedSubject = subjectDisplay && subjectDisplay !== '—' ? subjectDisplay : '';

  const details = [
    { label: 'Student ID', value: student.student_id ? formatDisplayStudentId(student.student_id) : '' },
    { label: 'Student Email', value: student.student_email || student.email || '' },
    { label: 'Student Phone', value: student.student_phone || student.phone || '' },
    { label: 'Parent / Guardian Name', value: student.parent_name || '' },
    { label: 'Parent / Guardian Phone', value: student.parent_phone || '' },
    { label: 'Subject', value: normalizedSubject },
    { label: 'Class Schedule', value: scheduleDisplay },
  ].filter((item) => String(item.value || '').trim() !== '');

  const totalPayable = primaryBalance ? (primaryBalance.total_payable ?? primaryBalance.totalPayable ?? 0) : 0;

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Student Profile Details" data-doodle-avoid="true">
        <div className={pStyles.profileHeader}>
          <div className={pStyles.identity}>
            <div className={pStyles.avatar} aria-hidden="true">{extractInitials(student.student_name)}</div>
            <h2 className={pStyles.studentName}>{student.student_name}</h2>
          </div>
          <span className={`${pStyles.statusBadge} ${badgeCls}`}>{badge.label}</span>
        </div>

        <div className={pStyles.detailGrid}>
          {details.map((item) => (
            <div key={item.label} className={pStyles.fieldCell}>
              <span className={pStyles.fieldLabel}>{item.label}</span>
              <strong className={pStyles.fieldValue}>{item.value}</strong>
            </div>
          ))}
        </div>
      </section>

      <StudentPortalPackagesCard summary={summary} />

      <div className={pStyles.bottomGrid}>
        <section
          ref={paymentsRef}
          id="student-portal-payments"
          className={styles.card}
          aria-label="Payments"
          data-doodle-avoid="true"
        >
          <h2 className={styles.cardTitle}>Payments</h2>
          {primaryBalance ? (
            <>
              <div className={styles.row}>
                <span className={styles.label}>Total Package Payable</span>
                <span className={styles.strong}>{formatCurrency(totalPayable, true, primaryBalance.currency)}</span>
              </div>
              <div className={styles.row}>
                <span className={styles.label}>Total Payments Received</span>
                <span className={styles.okText}>{formatCurrency(primaryBalance.totalPaid, true, primaryBalance.currency)}</span>
              </div>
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
          {payments.length > 0 ? (
            <div className={pStyles.tableWrap}>
              <table className={pStyles.paymentTable}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const cur = String(p.currency || 'INR').trim().toUpperCase();
                    return (
                      <tr key={p.payment_id}>
                        <td>{p.payment_date ? formatDate(p.payment_date) : '—'}</td>
                        <td className={styles.okText}>{formatCurrency(p.amount, true, cur)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.label}>No payments recorded yet.</div>
          )}
        </section>

        <StudentChangePasswordCard />
      </div>
    </div>
  );
};

import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { StudentChangePasswordCard } from './StudentChangePasswordCard';
import { extractInitials } from '../../auth/userProfileStorage';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatStatusBadge } from '../../lib/textFormat';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import styles from './studentPortal.module.css';
import pStyles from './studentPortalProfile.module.css';

interface StudentPortalProfileProps {
  data: StudentPortalData;
}

export const StudentPortalProfile: React.FC<StudentPortalProfileProps> = ({ data }) => {
  const { student, summary, balances, payments } = data;
  const primaryBalance = balances?.[0];
  const badge = formatStatusBadge(student.status);
  const badgeCls =
    badge.tone === 'success'
      ? pStyles.statusSuccess
      : badge.tone === 'warning'
      ? pStyles.statusWarning
      : pStyles.statusNeutral;

  const details: Array<{ label: string; value: string | number }> = [
    { label: 'Name', value: student.student_name || '—' },
    { label: 'Email', value: student.student_email || student.email || '—' },
    { label: 'Phone', value: student.student_phone || student.phone || '—' },
    { label: 'Parent / Guardian Name', value: student.parent_name || '—' },
    { label: 'Parent / Guardian Phone', value: student.parent_phone || '—' },
    { label: 'Subject', value: formatStudentSubjects(student.subject) || '—' },
    { label: 'Class Schedule', value: student.class_schedule || student.schedule || student.schedule_summary || '—' },
    { label: 'Status', value: badge.label },
    { label: 'Package Start', value: summary.package_start_date ? formatDate(summary.package_start_date) : '—' },
    { label: 'Package End', value: summary.package_end_date ? formatDate(summary.package_end_date) : '—' },
    { label: 'Classes Purchased', value: summary.total_purchased },
    { label: 'Classes Consumed', value: summary.total_consumed },
    { label: 'Classes Remaining', value: summary.classes_remaining },
  ];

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

      <section className={styles.card} aria-label="Payments" data-doodle-avoid="true">
        <h2 className={styles.cardTitle}>Payments</h2>
        {primaryBalance ? (
          <>
            <div className={styles.row}>
              <span className={styles.label}>Total Paid</span>
              <span className={styles.okText}>{formatCurrency(primaryBalance.totalPaid, true, primaryBalance.currency)}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Outstanding Balance</span>
              <span className={primaryBalance.outstanding > 0 ? styles.warnText : styles.okText}>
                {formatCurrency(primaryBalance.outstanding, true, primaryBalance.currency)}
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
                  <th>Currency</th>
                  <th>INR Equivalent</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const cur = String(p.currency || 'INR').trim().toUpperCase();
                  const inrText = cur === 'INR'
                    ? formatCurrency(p.amount, true, 'INR')
                    : p.in_inr !== undefined && p.in_inr !== null && Number(p.in_inr) > 0
                    ? formatCurrency(Number(p.in_inr), true, 'INR')
                    : '—';
                  return (
                    <tr key={p.payment_id}>
                      <td>{p.payment_date ? formatDate(p.payment_date) : '—'}</td>
                      <td className={styles.okText}>{formatCurrency(p.amount, true, cur)}</td>
                      <td><span className={pStyles.currTag}>{cur}</span></td>
                      <td className={styles.strong}>{inrText}</td>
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
  );
};

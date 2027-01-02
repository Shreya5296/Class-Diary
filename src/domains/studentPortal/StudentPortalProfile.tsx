import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { StudentChangePasswordCard } from './StudentChangePasswordCard';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import styles from './studentPortal.module.css';

interface StudentPortalProfileProps {
  data: StudentPortalData;
}

export const StudentPortalProfile: React.FC<StudentPortalProfileProps> = ({ data }) => {
  const primaryBalance = data.balances?.[0];

  return (
    <div className={styles.stack}>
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
        {data.payments.length > 0 ? (
          <div className={styles.list}>
            {data.payments.map((p) => (
              <div key={p.payment_id} className={styles.listItem}>
                <span className={styles.label}>{p.payment_date ? formatDate(p.payment_date) : '—'}</span>
                <span className={styles.strong}>{formatCurrency(p.amount, true, p.currency)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.label}>No payments recorded yet.</div>
        )}
      </section>

      <StudentChangePasswordCard />
    </div>
  );
};

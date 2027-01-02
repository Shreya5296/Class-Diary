import React from 'react';
import { StudentPortalData } from './studentPortalTypes';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import styles from './studentPortal.module.css';

interface StudentPortalPaymentsProps {
  data: StudentPortalData;
}

export const StudentPortalPayments: React.FC<StudentPortalPaymentsProps> = ({ data }) => {
  const primaryBalance = data.balances?.[0];

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Payments Summary">
        <h2 className={styles.cardTitle}>Payments &amp; Balance</h2>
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
      </section>

      <section className={styles.card} aria-label="Payment History">
        <h2 className={styles.cardTitle}>Payment History</h2>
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
    </div>
  );
};

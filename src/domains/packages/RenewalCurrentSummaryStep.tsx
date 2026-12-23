import React from 'react';
import { RenewalStudentSummary } from './packageRenewalTypes';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { getPackagePerClassRate } from './packagePlanCalculations';
import { formatClassCount } from '../../lib/textFormat';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatWeeklySchedule } from '../students/scheduleFormatter';
import styles from './renewalModal.module.css';

interface RenewalCurrentSummaryStepProps {
  summary: RenewalStudentSummary;
}

export const RenewalCurrentSummaryStep: React.FC<RenewalCurrentSummaryStepProps> = ({ summary }) => {
  const { package: pkg, cumulativePurchased, cumulativeConsumed, availableBalance, payments, schedules, sessions } = summary;
  const curr = pkg?.currency || 'INR';
  const passedSessions = sessions && sessions.length > 0 ? sessions : undefined;
  const perClassRate = pkg ? (getPackagePerClassRate(pkg, undefined, passedSessions) || Number(pkg.per_class || 0)) : 0;

  return (
    <div className={styles.stepWrap}>
      <h4 className={styles.stepHeading}>Step 2: Current Package &amp; Balance Status</h4>

      <div className={styles.balanceSummary}>
        <div>
          <div className={styles.metricLabel}>Cumulative Purchased</div>
          <div className={styles.metricNum}>{cumulativePurchased}</div>
        </div>
        <div>
          <div className={styles.metricLabel}>Classes Consumed</div>
          <div className={`${styles.metricNum} ${styles.metricDanger}`}>{cumulativeConsumed}</div>
        </div>
        <div>
          <div className={styles.metricLabel}>Current Available Balance</div>
          <div className={`${styles.metricNum} ${availableBalance > 0 ? styles.metricSuccess : styles.metricWarn}`}>
            {formatClassCount(availableBalance)}
          </div>
        </div>
      </div>

      <div className={styles.infoBox}>
        <div className={styles.infoBoxTitle}>
          Latest Package Configuration: {pkg?.plan_type || 'Per Class'} ({pkg?.class_duration || 60} mins)
        </div>
        <div className={styles.infoGrid}>
          <div>Price: <strong>{formatCurrency(Number(pkg?.package_price || pkg?.price || 0), true, curr)}</strong></div>
          <div>Per Class: <strong>{perClassRate > 0 ? formatRateAmount(perClassRate, true, curr) : '—'}</strong></div>
          <div>Dates: {pkg?.start_date ? formatDateDdMmYyyy(pkg.start_date) : '—'} to {(pkg?.end_date || pkg?.expiry_date) ? formatDateDdMmYyyy(pkg?.end_date || pkg?.expiry_date) : '—'}</div>
          <div>Status: <strong className={availableBalance > 0 ? styles.metricSuccess : styles.metricDanger}>{availableBalance > 0 ? 'Active Credits' : 'Exhausted'}</strong></div>
        </div>
        <div className={styles.carryNote}>
          ℹ️ Cumulative Balance ({availableBalance} remaining) will carry forward into newly purchased classes.
        </div>
      </div>

      <div className={styles.infoBox}>
        <div className={styles.infoBoxTitle}>Current Recurring Schedule</div>
        <div className={schedules.length > 0 ? undefined : styles.hintText}>
          {formatWeeklySchedule(schedules)}
        </div>
      </div>

      <div className={styles.infoBox}>
        <div className={styles.infoBoxTitle}>
          Payment History ({payments.length} transaction{payments.length === 1 ? '' : 's'})
        </div>
        {payments.length === 0 ? (
          <div className={styles.hintText}>No payment records recorded yet.</div>
        ) : (
          <div className={styles.payList}>
            {payments.map((p, idx) => {
              const pCurr = String(p.currency || curr).trim().toUpperCase();
              return (
                <div key={idx} className={styles.payRow}>
                  <span>{p.payment_date ? formatDateDdMmYyyy(p.payment_date) : '—'}</span>
                  <strong className={styles.payAmt}>{formatCurrency(Number(p.amount), true, pCurr)}</strong>
                  {pCurr !== 'INR' && p.in_inr ? <span className={styles.hintText}>({formatCurrency(Number(p.in_inr), true, 'INR')})</span> : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

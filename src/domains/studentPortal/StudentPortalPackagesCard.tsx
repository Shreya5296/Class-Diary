import React from 'react';
import { StudentPortalPackage, StudentPortalSummary } from './studentPortalTypes';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { formatDate, formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatClassCount } from '../../lib/textFormat';
import styles from './studentPortal.module.css';
import pStyles from './studentPortalProfile.module.css';

interface StudentPortalPackagesCardProps {
  summary: StudentPortalSummary;
  packages?: StudentPortalPackage[];
  currency?: string;
}

export const StudentPortalPackagesCard: React.FC<StudentPortalPackagesCardProps> = ({
  summary,
  packages = [],
  currency,
}) => {
  const cur = currency || packages[0]?.currency || 'INR';
  const planDisplay = summary.plan_type
    ? `${summary.plan_type}${summary.class_duration ? ` (${summary.class_duration} min)` : ''}`
    : summary.class_duration
    ? `${summary.class_duration} min`
    : '—';
  const rateVal = Number(summary.per_class_rate) || 0;

  const pkgDetails: Array<{ label: string; value: string | number }> = [
    { label: 'Plan', value: planDisplay },
    { label: 'Package Start', value: summary.package_start_date ? formatDate(summary.package_start_date) : '—' },
    { label: 'Package End', value: summary.package_end_date ? formatDate(summary.package_end_date) : '—' },
    { label: 'Next Due Date', value: summary.next_due_date ? formatDate(summary.next_due_date) : '—' },
    { label: 'Classes Purchased', value: summary.total_purchased },
    { label: 'Classes Consumed', value: summary.total_consumed },
    { label: 'Classes Remaining', value: summary.classes_remaining },
    { label: 'Classes Booked', value: summary.classes_booked ?? 0 },
    { label: 'Credits from Not Attended', value: summary.credits_from_not_attended ?? 0 },
    { label: 'Make-up Classes Pending', value: summary.make_up_pending ?? 0 },
    { label: 'Per-Class Rate', value: rateVal > 0 ? formatRateAmount(rateVal, true, cur) : '—' },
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

      {packages.length > 0 && (
        <div className={pStyles.tableWrap}>
          <table className={pStyles.paymentTable}>
            <thead>
              <tr>
                <th>Package Name</th>
                <th>Classes</th>
                <th>Rate per class</th>
                <th>Package Price</th>
                <th>Start Date</th>
                <th>End Date</th>
                <th>Next due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {packages.map((p, idx) => {
                const pRate = Number(p.per_class_rate) || 0;
                const pCur = p.currency || cur;
                const pStatus = String(p.status || 'ACTIVE').toUpperCase();
                return (
                  <tr key={p.package_id || `pkg_${idx}`}>
                    <td className={styles.strong}>{p.package_name || p.plan_type || '—'}</td>
                    <td>{formatClassCount(p.classes_purchased)}</td>
                    <td>{pRate > 0 ? formatRateAmount(pRate, true, pCur) : '—'}</td>
                    <td className={styles.strong}>{formatCurrency(Number(p.package_price) || 0, true, pCur)}</td>
                    <td>{p.start_date ? formatDateDdMmYyyy(p.start_date) : '—'}</td>
                    <td>{p.end_date ? formatDateDdMmYyyy(p.end_date) : '—'}</td>
                    <td>{p.next_due_date ? formatDateDdMmYyyy(p.next_due_date) : '—'}</td>
                    <td><span className={pStyles.currTag}>{pStatus}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

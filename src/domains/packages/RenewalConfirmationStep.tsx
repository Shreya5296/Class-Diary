import React from 'react';
import { RenewalFormData, RenewalStudentSummary } from './packageRenewalTypes';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { calculatePerClassRate } from './packageCalculations';
import { formatClassCount } from '../../lib/textFormat';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { formatWeeklySchedule } from '../students/scheduleFormatter';
import { previewRenewalImpact, formatUnscheduledRenewalMessage } from './renewalSchedulePreview';
import { isYearlyPackage } from './yearlyPackageCalculations';
import styles from './renewalModal.module.css';

interface RenewalConfirmationStepProps {
  summary: RenewalStudentSummary;
  data: RenewalFormData;
  onConfirmChange: (confirmed: boolean) => void;
}

export const RenewalConfirmationStep: React.FC<RenewalConfirmationStepProps> = ({
  summary, data, onConfirmChange,
}) => {
  const prevAvailable = summary.availableBalance;
  const newPurchased = Number(data.new_classes_purchased) || 0;
  const newAvailable = prevAvailable + newPurchased;
  const curr = data.currency || 'INR';
  const displayRate = calculatePerClassRate(Number(data.package_price), newPurchased) || Number(data.per_class) || 0;
  const yearly = isYearlyPackage(data.plan_type);
  const impact = previewRenewalImpact({
    sessions: summary.sessions, studentId: data.student?.student_id || summary.student.student_id,
    oldScheduleStr: summary.package?.class_schedule, oldPackageId: summary.package?.package_id, newSchedules: data.schedules,
    startDate: data.start_date, endDate: yearly ? data.end_date : undefined, newClassesPurchased: newPurchased, capToEndDate: yearly,
  });
  const effectiveEndDate = yearly ? data.end_date : (impact.derivedEndDate || data.end_date);

  return (
    <div className={styles.stepWrap}>
      <h4 className={styles.stepHeading}>Step 6: Renewal Confirmation Summary</h4>

      <div className={styles.rolloverCard}>
        <div className={styles.rolloverTitle}>Cumulative Credit Rollover Formula:</div>
        <div className={styles.rolloverMath}>
          <div>
            <div className={styles.hintText}>Previous Balance</div>
            <strong className={styles.rolloverNum}>{prevAvailable}</strong>
          </div>
          <span className={styles.mathOp}>+</span>
          <div>
            <div className={styles.hintText}>Newly Purchased</div>
            <strong className={styles.rolloverNum}>{newPurchased}</strong>
          </div>
          <span className={styles.mathOp}>=</span>
          <div>
            <div className={styles.hintText}>New Available Balance</div>
            <strong className={styles.rolloverNum}>{formatClassCount(newAvailable)}</strong>
          </div>
        </div>
      </div>

      <div className={`${styles.gridTwoCompact} ${styles.gridCompactSm}`}>
        <div className={styles.detailCard}>
          <div className={styles.infoBoxTitle}>Student Identity</div>
          <div>{data.student?.student_name || data.student?.full_name}</div>
          <div className={`${styles.candidateId} ${styles.idLeftZero}`}>ID: {formatDisplayStudentId(data.student?.student_id)}</div>
          <div className={`${styles.metricSuccess} ${styles.statusActiveNote}`}>Status will be: ACTIVE</div>
        </div>

        <div className={styles.detailCard}>
          <div className={styles.infoBoxTitle}>New Package Terms</div>
          <div>{data.plan_type} ({data.class_duration} min/session)</div>
          <div>Price: <strong>{formatCurrency(Number(data.package_price || 0), true, curr)}</strong></div>
          {displayRate > 0 ? <div>Rate: {formatRateAmount(displayRate, true, curr)}/class</div> : null}
        </div>

        <div className={styles.detailCard}>
          <div className={styles.infoBoxTitle}>New Weekly Schedule</div>
          <div>{formatWeeklySchedule(data.schedules)}</div>
          <div className={styles.hintText}>Effective from: {data.start_date ? formatDateDdMmYyyy(data.start_date) : 'immediate'}</div>
          <div className={styles.hintText}>Package ends: {effectiveEndDate ? formatDateDdMmYyyy(effectiveEndDate) : '—'}</div>
        </div>

        <div className={styles.detailCard}>
          <div className={styles.infoBoxTitle}>Payment Recording</div>
          {data.payment.record_payment && Number(data.payment.amount) > 0 ? (
            <div>
              <strong className={styles.payAmt}>{formatCurrency(Number(data.payment.amount), true, data.payment.currency || curr)}</strong>
              <div className={styles.hintText}>Date: {formatDateDdMmYyyy(data.payment.payment_date)}</div>
              {String(data.payment.currency || curr).trim().toUpperCase() !== 'INR' && data.payment.in_inr ? <div className={styles.hintText}>INR: {formatCurrency(Number(data.payment.in_inr), true, 'INR')}</div> : null}
            </div>
          ) : (
            <div className={`${styles.hintText} ${styles.italicHint}`}>No payment recorded at this time.</div>
          )}
        </div>
      </div>

      {impact.sessionsToCancel.length > 0 && (
        <div role="alert" className={styles.serverError}>
          <strong>Existing classes to be cancelled &amp; replaced ({impact.sessionsToCancel.length}):</strong>{' '}
          {impact.sessionsToCancel.map((s) => formatDateDdMmYyyy(s.schedule_date)).join(', ')}.
        </div>
      )}
      {impact.shortfall > 0 && (
        <div role="alert" className={styles.serverError}>
          {formatUnscheduledRenewalMessage(impact.shortfall, impact.unscheduledDates)} You can still apply this renewal; only the classes that fit will be scheduled.
        </div>
      )}

      <label className={`${styles.confirmLabel} ${data.confirmed ? styles.confirmLabelChecked : ''}`.trim()}>
        <input
          type="checkbox"
          checked={data.confirmed}
          onChange={(e) => onConfirmChange(e.target.checked)}
        />
        I confirm these renewal terms, credit rollover ({formatClassCount(newAvailable)} total), and schedule changes.
      </label>
    </div>
  );
};

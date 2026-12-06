import React from 'react';
import { RenewalPaymentInput } from './packageRenewalTypes';
import { formatCurrency } from '../../lib/currencyFormat';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

export interface RenewalPaymentStepProps {
  payment: RenewalPaymentInput;
  packagePrice: string;
  currency: string;
  onChange: (payment: RenewalPaymentInput) => void;
}

export const RenewalPaymentStep: React.FC<RenewalPaymentStepProps> = ({
  payment, packagePrice, currency, onChange,
}) => {
  const pkgPriceNum = Number(packagePrice) || 0;
  const payAmtNum = Number(payment.amount) || 0;
  const isFullPayment = payAmtNum >= pkgPriceNum && pkgPriceNum > 0;
  const isPartialPayment = payAmtNum > 0 && payAmtNum < pkgPriceNum;

  const handleFullPay = () => {
    onChange({ ...payment, record_payment: true, amount: packagePrice });
  };

  const handleToggleRecord = (checked: boolean) => {
    onChange({
      ...payment,
      record_payment: checked,
      amount: checked ? (payment.amount || packagePrice) : '',
    });
  };

  return (
    <div className={styles.stepWrap}>
      <h4 className={styles.stepHeading}>Step 5: Record Payment for Renewal</h4>

      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 500 }}>
        <input
          type="checkbox"
          checked={payment.record_payment}
          onChange={(e) => handleToggleRecord(e.target.checked)}
        />
        Record payment transaction now
      </label>

      {payment.record_payment ? (
        <div className={styles.payCard}>
          <div className={styles.stepHeaderRow}>
            <span className={styles.hintText}>
              Package Total: <strong>{formatCurrency(pkgPriceNum, true, currency)}</strong>
            </span>
            <button type="button" onClick={handleFullPay} className={styles.fillBtn}>
              Fill Full Amount
            </button>
          </div>

          <div className={styles.gridTwoCompact}>
            <div>
              <label className={styles.fieldLabel}>Payment Amount ({currency}) *</label>
              <input
                type="number" step="0.01" value={payment.amount}
                onChange={(e) => onChange({ ...payment, amount: e.target.value })}
                placeholder="0.00" className={formStyles.input}
              />
              <span className={isFullPayment ? styles.metricSuccess : isPartialPayment ? styles.metricWarn : styles.hintText} style={{ fontSize: '11px' }}>
                {isFullPayment ? '✓ Full payment' : isPartialPayment ? '⚠️ Partial payment' : ''}
              </span>
            </div>

            <div>
              <label className={styles.fieldLabel}>Payment Date *</label>
              <input
                type="date" value={payment.payment_date}
                onChange={(e) => onChange({ ...payment, payment_date: e.target.value })}
                className={formStyles.input}
              />
            </div>

            {currency !== 'INR' && (
              <div>
                <label className={styles.fieldLabel}>INR Equivalent (₹)</label>
                <input
                  type="number" step="0.01" value={payment.in_inr || ''}
                  onChange={(e) => onChange({ ...payment, in_inr: e.target.value })}
                  placeholder="e.g. 6930" className={formStyles.input}
                />
              </div>
            )}

            <div>
              <label className={styles.fieldLabel}>Reference / Notes</label>
              <input
                type="text" value={payment.reference_number || ''}
                onChange={(e) => onChange({ ...payment, reference_number: e.target.value })}
                placeholder="e.g. Bank transfer, AUD-REC-902" className={formStyles.input}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.payOptNote}>
          ℹ️ Payment is optional upon renewal. You can record payments later under Finances without altering class credit entitlement.
        </div>
      )}
    </div>
  );
};

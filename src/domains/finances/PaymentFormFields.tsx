import React from 'react';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { PaymentFormValues, PaymentFormErrors } from './paymentFormValidation';
import { resolveStoredExchangeRateInfo } from './paymentIdempotencyState';
import { getPaymentSchedulePreview } from './paymentScheduleHelper';
import { SearchableStudentSelect } from './SearchableStudentSelect';
import { DateField } from '../../components/forms/DateField';
import { errorStyle } from './paymentModalStyles';
import formStyles from '../../components/forms/forms.module.css';
import styles from './financesPage.module.css';

const SUPPORTED_CURRENCIES = ['INR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

interface PaymentFormFieldsProps {
  values: PaymentFormValues;
  errors: PaymentFormErrors;
  students: Student[];
  packages?: Package[];
  payments?: Payment[];
  scheduleClasses?: boolean;
  onScheduleClassesChange?: (checked: boolean) => void;
  studentSearch?: string;
  onStudentSearchChange?: (search: string) => void;
  onStudentChange: (studentId: string) => void;
  onValuesChange: (values: PaymentFormValues) => void;
  disabled?: boolean;
}

export const PaymentFormFields: React.FC<PaymentFormFieldsProps> = ({
  values,
  errors,
  students,
  packages = [],
  payments = [],
  scheduleClasses = true,
  onScheduleClassesChange,
  onStudentChange,
  onValuesChange,
  disabled = false,
}) => {
  const curUpper = values.currency.toUpperCase();
  const isForeign = curUpper !== 'INR';
  const rateInfo = isForeign ? resolveStoredExchangeRateInfo(values.student_id, curUpper, payments) : null;
  const displayRate = rateInfo ? Math.round(rateInfo.rate * 100) / 100 : null;
  const schedulePreview = getPaymentSchedulePreview(values.student_id, values.amount, values.currency, values.in_inr, packages, payments);

  return (
    <div className={styles.modalForm}>
      <div>
        <SearchableStudentSelect students={students} selectedStudentId={values.student_id} onChange={onStudentChange} error={errors.student_id} disabled={disabled} />
        {errors.student_id && <div style={errorStyle}>{errors.student_id}</div>}
      </div>

      <div className={styles.gridTwo}>
        <div>
          <DateField id="payment-date" aria-label="Payment date" value={values.payment_date} onChange={(iso) => onValuesChange({ ...values, payment_date: iso })} disabled={disabled} error={Boolean(errors.payment_date)} />
          {errors.payment_date && <div style={errorStyle}>{errors.payment_date}</div>}
        </div>
        <div>
          <select aria-label="Currency" className={`${formStyles.select} ${styles.selectPad}`} value={values.currency} onChange={(e) => onValuesChange({ ...values, currency: e.target.value })} disabled={disabled}>
            {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className={isForeign ? styles.gridTwo : styles.gridOne}>
        <div>
          <input type="number" min="0.01" step="any" aria-label={isForeign ? 'Amount in original currency' : 'Amount in INR'} placeholder={isForeign ? 'Amount in original currency' : 'Amount in INR'} className={`${formStyles.input} ${errors.amount ? formStyles.inputError : ''}`} value={values.amount} onChange={(e) => onValuesChange({ ...values, amount: e.target.value })} aria-invalid={Boolean(errors.amount)} disabled={disabled} />
          {errors.amount && <div style={errorStyle}>{errors.amount}</div>}
        </div>

        {isForeign && (
          <div>
            <input type="number" min="0.01" step="any" aria-label="Amount in INR" placeholder="Amount in INR" className={`${formStyles.input} ${errors.in_inr ? formStyles.inputError : ''}`} value={values.in_inr} onChange={(e) => onValuesChange({ ...values, in_inr: e.target.value })} aria-invalid={Boolean(errors.in_inr)} disabled={disabled} />
            {errors.in_inr && <div style={errorStyle}>{errors.in_inr}</div>}
          </div>
        )}
      </div>

      {isForeign && (
        <div role="note" className={styles.cellSub}>
          {displayRate !== null
            ? `${rateInfo?.source === 'student' ? 'Last rate for this student' : 'Last rate used'}: 1 ${curUpper} = ₹${displayRate} (editable)`
            : `No previous ${curUpper} rate found — enter the INR equivalent manually.`}
        </div>
      )}

      {schedulePreview && (
        <div className={styles.cellStack}>
          <label className={styles.unverifiedCheck}>
            <input
              type="checkbox"
              className={styles.checkInput}
              checked={schedulePreview.classesCovered >= 1 && scheduleClasses}
              disabled={disabled || schedulePreview.classesCovered < 1}
              onChange={(e) => onScheduleClassesChange?.(e.target.checked)}
            />
            <span>
              {schedulePreview.classesCovered >= 1
                ? `Schedule ${schedulePreview.classesCovered} ${schedulePreview.classesCovered === 1 ? 'class' : 'classes'} from this payment${schedulePreview.schedule ? ` (${schedulePreview.schedule})` : ''}`
                : `Schedule classes from this payment${schedulePreview.schedule ? ` (${schedulePreview.schedule})` : ''}`}
            </span>
          </label>
          {schedulePreview.classesCovered < 1 && (
            <div role="note" className={styles.cellSub}>Amount does not cover a whole class.</div>
          )}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { RenewalFormData } from './packageRenewalTypes';
import { calculatePerClassRate } from './packageCalculations';
import { formatRateAmount } from '../../lib/currencyFormat';
import { DateField } from '../../components/forms/DateField';
import { CLASS_DURATION_OPTIONS } from './packageDurations';
import { isYearlyPackage } from './yearlyPackageCalculations';
import { applyRenewalDerivedFields, computeRenewalEndDate, computeTotalFromRate, RenewalDerivedContext } from './renewalCalculations';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

interface RenewalPackageDetailsStepProps {
  data: RenewalFormData;
  onChange: (field: keyof RenewalFormData, value: any) => void;
  errors?: Record<string, string>;
  derivedCtx?: RenewalDerivedContext;
}

/**
 * Pure field-edit transition: direction is determined strictly by which field
 * the user edited, never by whether `package_price` happens to be non-empty.
 */
export function applyPackageDetailsEdit(
  data: RenewalFormData,
  field: 'package_price' | 'new_classes_purchased' | 'per_class' | 'start_date' | 'end_date' | 'plan_type',
  value: string,
  derivedCtx?: RenewalDerivedContext
): RenewalFormData {
  if (field === 'package_price') {
    const count = Number(data.new_classes_purchased);
    const rate = count > 0 && Number(value) > 0 ? String(calculatePerClassRate(Number(value), count)) : '';
    return { ...data, package_price: value, per_class: rate };
  }
  if (field === 'new_classes_purchased') {
    const count = Number(value);
    const rate = Number(data.per_class);
    const nextPrice = count > 0 && rate > 0 ? computeTotalFromRate(count, rate) : '';
    return applyRenewalDerivedFields({ ...data, new_classes_purchased: value, package_price: nextPrice }, derivedCtx);
  }
  if (field === 'per_class') {
    const rate = Number(value);
    const count = Number(data.new_classes_purchased);
    const nextPrice = rate > 0 && count > 0 ? computeTotalFromRate(count, rate) : '';
    return { ...data, per_class: value, package_price: nextPrice };
  }
  if (field === 'plan_type') {
    const switchingToYearly = isYearlyPackage(value) && !isYearlyPackage(data.plan_type);
    const base: RenewalFormData = { ...data, plan_type: value, ...(switchingToYearly ? { end_date: '', next_due_date: '' } : {}) };
    return applyRenewalDerivedFields(base, derivedCtx);
  }
  return applyRenewalDerivedFields({ ...data, [field]: value }, derivedCtx);
}

export const RenewalPackageDetailsStep: React.FC<RenewalPackageDetailsStepProps> = ({
  data, onChange, errors = {}, derivedCtx,
}) => {
  const yearly = isYearlyPackage(data.plan_type);
  const emit = (next: RenewalFormData, fields: Array<keyof RenewalFormData>) => {
    for (const f of fields) {
      if (next[f] !== data[f]) onChange(f, next[f]);
    }
  };

  const handlePriceChange = (val: string) => emit(applyPackageDetailsEdit(data, 'package_price', val, derivedCtx), ['package_price', 'per_class']);
  const handleClassesChange = (val: string) => emit(applyPackageDetailsEdit(data, 'new_classes_purchased', val, derivedCtx), ['new_classes_purchased', 'package_price', 'end_date', 'next_due_date']);
  const handlePerClassChange = (val: string) => emit(applyPackageDetailsEdit(data, 'per_class', val, derivedCtx), ['per_class', 'package_price']);
  const handlePlanTypeChange = (val: string) => emit(applyPackageDetailsEdit(data, 'plan_type', val, derivedCtx), ['plan_type', 'end_date', 'next_due_date', 'new_classes_purchased', 'package_price']);
  const handleStartDateChange = (val: string) => emit(applyPackageDetailsEdit(data, 'start_date', val, derivedCtx), ['start_date', 'end_date', 'next_due_date', 'new_classes_purchased', 'package_price']);
  const handleEndDateChange = (val: string) => emit(applyPackageDetailsEdit(data, 'end_date', val, derivedCtx), ['end_date', 'new_classes_purchased', 'package_price']);

  const displayedEndDate = yearly
    ? data.end_date
    : (applyRenewalDerivedFields(data, derivedCtx).end_date || computeRenewalEndDate(data.start_date, data.schedules, data.new_classes_purchased) || '');
  const displayRate = calculatePerClassRate(Number(data.package_price), Number(data.new_classes_purchased)) || Number(data.per_class) || 0;

  return (
    <div className={styles.stepWrap}>
      <h4 className={styles.stepHeading}>Step 3: Configure New Package Commercial Terms</h4>
      <div className={styles.gridTwo}>
        <div>
          <label className={styles.fieldLabel}>Plan Type</label>
          <select value={data.plan_type} onChange={(e) => handlePlanTypeChange(e.target.value)} className={formStyles.select}>
            <option value="Package">Package</option>
            <option value="Per Class">Per Class</option>
            <option value="Hourly">Hourly</option>
            <option value="Yearly">Yearly</option>
            {data.plan_type === 'PACKAGE' && <option value="PACKAGE">Package</option>}
          </select>
        </div>
        <div>
          <label className={styles.fieldLabel}>Currency *</label>
          <select value={data.currency} onChange={(e) => onChange('currency', e.target.value)} className={formStyles.select}>
            <option value="INR">INR (₹)</option>
            <option value="AUD">AUD (A$)</option>
            <option value="USD">USD ($)</option>
            <option value="GBP">GBP (£)</option>
            <option value="EUR">EUR (€)</option>
            <option value="SGD">SGD (S$)</option>
          </select>
        </div>
        <div>
          <label className={styles.fieldLabel}>Newly Purchased Classes *</label>
          <input
            type="number" min="1" value={data.new_classes_purchased}
            onChange={(e) => handleClassesChange(e.target.value)} placeholder="e.g. 12"
            className={`${formStyles.input} ${errors.new_classes_purchased ? formStyles.inputError : ''}`.trim()}
          />
          {errors.new_classes_purchased && <span className={styles.errText}>{errors.new_classes_purchased}</span>}
        </div>
        <div>
          <label className={styles.fieldLabel}>Class Duration</label>
          <select value={data.class_duration} onChange={(e) => onChange('class_duration', e.target.value)} className={formStyles.select}>
            {CLASS_DURATION_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </div>
        <div>
          <label className={styles.fieldLabel}>Per-Class Fee ({data.currency})</label>
          <input type="number" step="any" value={data.per_class} onChange={(e) => handlePerClassChange(e.target.value)} placeholder="e.g. 10.50" className={formStyles.input} />
          {displayRate > 0 && <span className={styles.hintText}>Rate: {formatRateAmount(displayRate, true, data.currency)} / class</span>}
        </div>
        <div>
          <label className={styles.fieldLabel}>Total Package Price ({data.currency})</label>
          <input type="number" step="0.01" value={data.package_price} onChange={(e) => handlePriceChange(e.target.value)} placeholder="e.g. 126.00" className={formStyles.input} />
        </div>
        <div>
          <label className={styles.fieldLabel}>Package Start Date</label>
          <DateField value={data.start_date} onChange={handleStartDateChange} aria-label="Package Start Date" />
        </div>
        <div>
          <label className={styles.fieldLabel}>Package End Date</label>
          <DateField value={displayedEndDate} onChange={handleEndDateChange} disabled={!yearly} aria-label="Package End Date" />
          <span className={styles.hintText}>
            {yearly
              ? (data.end_date ? 'Class count and total derive from your dates and schedule.' : 'Enter an end date to derive class count and total from the schedule.')
              : (displayedEndDate ? 'Calculated from the schedule and class count.' : 'Add a start date, class count, and weekly schedule slot on Step 4 to calculate.')}
          </span>
        </div>
      </div>
    </div>
  );
};

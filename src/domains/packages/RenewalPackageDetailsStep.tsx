import React from 'react';
import { RenewalFormData } from './packageRenewalTypes';
import { calculatePerClassRate } from './packageCalculations';
import { formatRateAmount } from '../../lib/currencyFormat';
import { DateField } from '../../components/forms/DateField';
import { CLASS_DURATION_OPTIONS } from './packageDurations';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

interface RenewalPackageDetailsStepProps {
  data: RenewalFormData;
  onChange: (field: keyof RenewalFormData, value: any) => void;
  errors?: Record<string, string>;
}

export const RenewalPackageDetailsStep: React.FC<RenewalPackageDetailsStepProps> = ({
  data, onChange, errors = {},
}) => {
  const handlePriceChange = (val: string) => {
    onChange('package_price', val);
    const count = Number(data.new_classes_purchased);
    if (count > 0 && val) {
      const perClass = calculatePerClassRate(Number(val), count);
      onChange('per_class', perClass > 0 ? String(perClass) : '');
    }
  };

  const handleClassesChange = (val: string) => {
    onChange('new_classes_purchased', val);
    const count = Number(val);
    const price = Number(data.package_price);
    if (count > 0 && price > 0) {
      const perClass = calculatePerClassRate(price, count);
      onChange('per_class', perClass > 0 ? String(perClass) : '');
    } else if (count > 0 && Number(data.per_class) > 0) {
      onChange('package_price', String(Math.round(count * Number(data.per_class) * 100) / 100));
    }
  };

  const handlePerClassChange = (val: string) => {
    onChange('per_class', val);
    const rate = Number(val);
    const count = Number(data.new_classes_purchased);
    if (rate > 0 && count > 0) onChange('package_price', String(Math.round(count * rate * 100) / 100));
  };

  const derivedRate = calculatePerClassRate(Number(data.package_price), Number(data.new_classes_purchased)) || Number(data.per_class) || 0;
  return (
    <div className={styles.stepWrap}>
      <h4 className={styles.stepHeading}>Step 3: Configure New Package Commercial Terms</h4>
      <div className={styles.gridTwo}>
        <div>
          <label className={styles.fieldLabel}>Plan Type</label>
          <select value={data.plan_type} onChange={(e) => onChange('plan_type', e.target.value)} className={formStyles.select}>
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
          {derivedRate > 0 && <span className={styles.hintText}>Rate: {formatRateAmount(derivedRate, true, data.currency)} / class</span>}
        </div>
        <div>
          <label className={styles.fieldLabel}>Total Package Price ({data.currency})</label>
          <input type="number" step="0.01" value={data.package_price} onChange={(e) => handlePriceChange(e.target.value)} placeholder="e.g. 126.00" className={formStyles.input} />
        </div>
        <div>
          <label className={styles.fieldLabel}>Package Start Date</label>
          <DateField value={data.start_date} onChange={(val) => onChange('start_date', val)} aria-label="Package Start Date" />
        </div>
        <div>
          <label className={styles.fieldLabel}>Package End Date</label>
          <DateField value={data.end_date} onChange={(val) => onChange('end_date', val)} aria-label="Package End Date" />
        </div>
      </div>
    </div>
  );
};

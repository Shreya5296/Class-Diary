import React, { useState, useEffect, useRef } from 'react';
import { PackageDetails, ScheduleItem } from './registrationTypes';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import { calculatePerClassRate } from '../packages/packageCalculations';
import { isYearlyPackage, calculateYearlyOccurrencesCount } from '../packages/yearlyPackageCalculations';
import { formatRateAmount } from '../../lib/currencyFormat';

const PLAN_TYPES = ['Package', 'Annual / Early Childhood', 'Per Class', 'Hourly', 'Monthly'];
const CURRENCIES = ['INR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];
const DURATION_OPTIONS = [
  { value: '30', label: '30 minutes' },
  { value: '40', label: '40 minutes' },
  { value: '60', label: '60 minutes' },
];

export interface PackageDetailsSectionProps {
  values: PackageDetails;
  errors?: Partial<Record<keyof PackageDetails, string>>;
  onChange: (field: keyof PackageDetails, value: string) => void;
  firstClassDate?: string;
  schedules?: ScheduleItem[];
  disabled?: boolean;
}

export const PackageDetailsSection: React.FC<PackageDetailsSectionProps> = ({
  values, errors, onChange, firstClassDate = '', schedules = [], disabled = false,
}) => {
  const [, setIsManualOverride] = useState(false);
  const prevPriceRef = useRef(values.package_price);
  const prevClassesRef = useRef(values.classes_purchased);
  const isYearly = isYearlyPackage(values.plan_type);
  const yearlyCount = isYearly && firstClassDate && values.end_date
    ? calculateYearlyOccurrencesCount(firstClassDate, values.end_date, schedules)
    : 0;

  useEffect(() => {
    if (!isYearly) return;
    const nextStr = yearlyCount > 0 ? String(yearlyCount) : '';
    if (nextStr !== values.classes_purchased) onChange('classes_purchased', nextStr);
  }, [isYearly, yearlyCount, values.classes_purchased, onChange]);

  useEffect(() => {
    const priceChanged = prevPriceRef.current !== values.package_price;
    const classesChanged = prevClassesRef.current !== values.classes_purchased;

    if (priceChanged || classesChanged) {
      prevPriceRef.current = values.package_price;
      prevClassesRef.current = values.classes_purchased;
      setIsManualOverride(false);
      const rate = calculatePerClassRate(values.package_price, values.classes_purchased);
      onChange('per_class', rate > 0 ? String(rate) : '');
    }
  }, [values.package_price, values.classes_purchased, onChange]);

  const handlePerClassChange = (val: string) => {
    setIsManualOverride(true);
    onChange('per_class', val);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h4 style={{ margin: 0, fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--color-text-main)', borderBottom: '1px solid var(--color-border-subtle)', paddingBottom: '6px' }}>
        3. Package Details
      </h4>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
        <FormField label="Plan Type">
          <select className={formStyles.select} style={{ paddingRight: '2.5rem' }} value={values.plan_type} onChange={(e) => onChange('plan_type', e.target.value)} disabled={disabled}>
            {PLAN_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
          </select>
        </FormField>
        <FormField label="Currency">
          <select className={formStyles.select} style={{ paddingRight: '2.5rem' }} value={values.currency} onChange={(e) => onChange('currency', e.target.value)} disabled={disabled}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </FormField>
        <FormField label="Class Duration" error={errors?.class_duration}>
          <select className={`${formStyles.select} ${errors?.class_duration ? formStyles.inputError : ''}`} style={{ paddingRight: '2.5rem' }} value={values.class_duration || ''} onChange={(e) => onChange('class_duration', e.target.value)} disabled={disabled}>
            <option value="">Select duration…</option>
            {DURATION_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </FormField>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
        <FormField label="Package Price" error={errors?.package_price}>
          <input type="number" min="0" step="any" className={`${formStyles.input} ${errors?.package_price ? formStyles.inputError : ''}`} placeholder="e.g. 25000" value={values.package_price} onChange={(e) => onChange('package_price', e.target.value)} disabled={disabled} />
        </FormField>
        <FormField label={isYearly ? 'Classes (Calculated)' : 'Classes Purchased'} error={errors?.classes_purchased}>
          <input
            type={isYearly ? 'text' : 'number'}
            min={isYearly ? undefined : '1'}
            step={isYearly ? undefined : '1'}
            readOnly={isYearly}
            className={`${formStyles.input} ${errors?.classes_purchased ? formStyles.inputError : ''}`}
            placeholder={isYearly ? 'Auto-calculated' : 'e.g. 20'}
            value={isYearly ? (yearlyCount > 0 ? `${yearlyCount} classes` : 'Provide dates & schedule') : values.classes_purchased}
            onChange={(e) => !isYearly && onChange('classes_purchased', e.target.value)}
            disabled={disabled}
            style={isYearly ? { backgroundColor: 'var(--color-bg-subtle)', fontWeight: 600 } : undefined}
          />
        </FormField>
        <FormField label="Per-Class Rate" error={errors?.per_class}>
          <input type="number" min="0" step="any" className={`${formStyles.input} ${errors?.per_class ? formStyles.inputError : ''}`} placeholder="Calculated automatically" value={values.per_class} onChange={(e) => handlePerClassChange(e.target.value)} disabled={disabled} />
          {Number(values.per_class) > 0 && <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Rate: {formatRateAmount(Number(values.per_class), true, values.currency)} / class</span>}
        </FormField>
        {isYearly && (
          <FormField label="Package End Date" required error={errors?.end_date}>
            <input type="date" aria-label="Package End Date" className={`${formStyles.input} ${errors?.end_date ? formStyles.inputError : ''}`} value={values.end_date || ''} onChange={(e) => onChange('end_date', e.target.value)} disabled={disabled} />
          </FormField>
        )}
      </div>
    </div>
  );
};

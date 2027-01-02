import React from 'react';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import { PackageFormData } from './EditStudentPackageSection';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { formatRateAmount } from '../../lib/currencyFormat';
import { formatClassCount } from '../../lib/textFormat';
import { DateField } from '../../components/forms/DateField';
import { CLASS_DURATION_OPTIONS } from '../packages/packageDurations';
import { isYearlyPackage } from '../packages/yearlyPackageCalculations';
import modalStyles from './studentForms.module.css';

const BASE_CURRENCIES = [
  { value: 'INR', label: 'INR (₹)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'AUD', label: 'AUD (A$)' },
  { value: 'CAD', label: 'CAD (C$)' },
  { value: 'SGD', label: 'SGD (S$)' },
  { value: 'AED', label: 'AED' },
];

function buildPlanTypeOptions(savedPlanType: string): Array<{ value: string; label: string }> {
  const saved = savedPlanType.trim();
  const options = [
    { value: /^package$/i.test(saved) ? saved : 'Package', label: 'Package (Class Block)' },
    { value: isYearlyPackage(saved) ? saved : 'Annual / Early Childhood', label: 'Annual / Early Childhood Package' },
    { value: /^monthly$/i.test(saved) ? saved : 'Monthly', label: 'Monthly Retainer' },
    { value: /^per[\s_-]*class$/i.test(saved) ? saved : 'Per-Class', label: 'Per-Class Billing' },
    { value: /^hourly$/i.test(saved) ? saved : 'Hourly', label: 'Hourly' },
  ];
  if (saved && !options.some((opt) => opt.value === saved)) {
    options.push({ value: saved, label: saved });
  }
  return options;
}

function buildCurrencyOptions(savedCurrency: string): Array<{ value: string; label: string }> {
  const saved = savedCurrency.trim();
  const upper = saved.toUpperCase();
  let matched = false;
  const options = BASE_CURRENCIES.map((opt) => {
    if (saved && opt.value.toUpperCase() === upper) {
      matched = true;
      return { ...opt, value: saved };
    }
    return opt;
  });
  if (saved && !matched) {
    options.push({ value: saved, label: saved });
  }
  return options;
}

interface EditStudentPackageFieldsProps {
  values: PackageFormData;
  errors?: Record<string, string>;
  isYearly: boolean;
  yearlyCount: number;
  projectedLastDate: string;
  disabled?: boolean;
  onChange: (field: keyof PackageFormData, value: string) => void;
  onManualRateOverride: () => void;
}

export const EditStudentPackageFields: React.FC<EditStudentPackageFieldsProps> = ({
  values, errors = {}, isYearly, yearlyCount, projectedLastDate, disabled = false, onChange, onManualRateOverride,
}) => {
  const planTypeOptions = buildPlanTypeOptions(values.plan_type || '');
  const currencyOptions = buildCurrencyOptions(values.currency || '');
  const dateOrderError = values.start_date && values.end_date && values.start_date > values.end_date
    ? 'End date cannot be before start date.'
    : errors.end_date;

  return (
    <>
      <div className={modalStyles.grid180}>
        <FormField label="Plan Type" error={errors.plan_type}>
          <select className={formStyles.select} value={values.plan_type} onChange={(e) => onChange('plan_type', e.target.value)} disabled={disabled}>
            {planTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Currency" error={errors.currency}>
          <select className={formStyles.select} value={values.currency} onChange={(e) => onChange('currency', e.target.value)} disabled={disabled}>
            {currencyOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Class Duration" error={errors.class_duration}>
          <select className={formStyles.select} value={values.class_duration || ''} onChange={(e) => onChange('class_duration', e.target.value)} disabled={disabled}>
            <option value="">Select duration…</option>
            {CLASS_DURATION_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </FormField>
      </div>

      <div className={modalStyles.grid180}>
        <FormField label="Package Price" error={errors.package_price}>
          <input className={formStyles.input} type="number" min="0" step="any" value={values.package_price} onChange={(e) => onChange('package_price', e.target.value)} placeholder="e.g. 15000" disabled={disabled} />
        </FormField>
        <FormField label={isYearly ? 'Classes (Calculated)' : 'Classes Purchased'} error={errors.classes_purchased}>
          <input
            className={`${formStyles.input} ${isYearly ? modalStyles.readonlyStrong : ''}`.trim()}
            type={isYearly ? 'text' : 'number'}
            min={isYearly ? undefined : 1}
            step={isYearly ? undefined : 1}
            readOnly={isYearly}
            value={isYearly ? (yearlyCount > 0 ? formatClassCount(yearlyCount) : 'Provide dates & schedule') : values.classes_purchased}
            onChange={(e) => !isYearly && onChange('classes_purchased', e.target.value)}
            placeholder={isYearly ? 'Auto-calculated' : 'e.g. 10'}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Per-Class Rate" error={errors.per_class}>
          <input className={formStyles.input} type="number" min="0" step="any" value={values.per_class} onChange={(e) => { onManualRateOverride(); onChange('per_class', e.target.value); }} placeholder="Calculated automatically" disabled={disabled} />
          {Number(values.per_class) > 0 && <span className={modalStyles.hintSm}>Rate: {formatRateAmount(Number(values.per_class), true, values.currency)} / class</span>}
        </FormField>
        {!isYearly && (
          <FormField label="Projected Last Class Date">
            <input className={`${formStyles.input} ${modalStyles.readonlyDisabled}`} type="text" readOnly value={projectedLastDate ? formatDateDdMmYyyy(projectedLastDate) : 'Calculated from schedule & classes'} disabled />
          </FormField>
        )}
      </div>

      <div className={modalStyles.grid180}>
        <FormField label="Package Start Date" error={errors.start_date}>
          <DateField value={values.start_date || ''} onChange={(val) => onChange('start_date', val)} disabled={disabled} aria-label="Package Start Date" />
        </FormField>
        <FormField label="Package End Date" required={isYearly} error={dateOrderError}>
          <DateField value={values.end_date || ''} onChange={(val) => onChange('end_date', val)} disabled={disabled} aria-label="Package End Date" error={Boolean(dateOrderError)} />
        </FormField>
        <FormField label="Next Due Date" error={errors.next_due_date}>
          <DateField value={values.next_due_date || ''} onChange={(val) => onChange('next_due_date', val)} disabled={disabled} aria-label="Next Due Date" />
        </FormField>
      </div>
    </>
  );
};

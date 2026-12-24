import React, { useState, useEffect, useRef } from 'react';
import { PackageDetails, ScheduleItem } from './registrationTypes';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import { calculatePerClassRate, calculatePackageDates } from '../packages/packageCalculations';
import { isYearlyPackage, calculateYearlyOccurrencesCount } from '../packages/yearlyPackageCalculations';
import { formatRateAmount } from '../../lib/currencyFormat';
import { formatClassCount } from '../../lib/textFormat';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { DateField } from '../../components/forms/DateField';
import { CLASS_DURATION_OPTIONS } from '../packages/packageDurations';
import modalStyles from './studentForms.module.css';

const PLAN_TYPES = ['Package', 'Annual / Early Childhood', 'Per Class', 'Hourly', 'Monthly'];
const CURRENCIES = ['INR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD', 'AED'];

interface PackageDetailsSectionProps {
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
  const derivedPackageEndDate = !isYearly && firstClassDate && schedules.length > 0 && Number(values.classes_purchased) > 0
    ? calculatePackageDates(firstClassDate, schedules.map((s) => s.day_of_week), Number(values.classes_purchased)).endDate
    : '';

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
    <div className={modalStyles.sectionCol}>
      <h4 className={modalStyles.sectionHeadingDivider}>
        3. Package Details
      </h4>

      <div className={modalStyles.grid200}>
        <FormField label="Plan Type">
          <select className={`${formStyles.select} ${modalStyles.selectArrowPad}`} value={values.plan_type} onChange={(e) => onChange('plan_type', e.target.value)} disabled={disabled}>
            {PLAN_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
          </select>
        </FormField>
        <FormField label="Currency">
          <select className={`${formStyles.select} ${modalStyles.selectArrowPad}`} value={values.currency} onChange={(e) => onChange('currency', e.target.value)} disabled={disabled}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </FormField>
        <FormField label="Class Duration" error={errors?.class_duration}>
          <select className={`${formStyles.select} ${errors?.class_duration ? formStyles.inputError : ''} ${modalStyles.selectArrowPad}`} value={values.class_duration || ''} onChange={(e) => onChange('class_duration', e.target.value)} disabled={disabled}>
            <option value="">Select duration…</option>
            {CLASS_DURATION_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
        </FormField>
      </div>

      <div className={modalStyles.grid200}>
        <FormField label="Package Price" error={errors?.package_price}>
          <input type="number" min="0" step="any" className={`${formStyles.input} ${errors?.package_price ? formStyles.inputError : ''}`} placeholder="e.g. 25000" value={values.package_price} onChange={(e) => onChange('package_price', e.target.value)} disabled={disabled} />
        </FormField>
        <FormField label={isYearly ? 'Classes (Calculated)' : 'Classes Purchased'} error={errors?.classes_purchased}>
          <input
            type={isYearly ? 'text' : 'number'}
            min={isYearly ? undefined : '1'}
            step={isYearly ? undefined : '1'}
            readOnly={isYearly}
            className={`${formStyles.input} ${errors?.classes_purchased ? formStyles.inputError : ''} ${isYearly ? modalStyles.readonlyStrong : ''}`.trim()}
            placeholder={isYearly ? 'Auto-calculated' : 'e.g. 20'}
            value={isYearly ? (yearlyCount > 0 ? formatClassCount(yearlyCount) : 'Provide dates & schedule') : values.classes_purchased}
            onChange={(e) => !isYearly && onChange('classes_purchased', e.target.value)}
            disabled={disabled}
          />
        </FormField>
        <FormField label="Per-Class Rate" error={errors?.per_class}>
          <input type="number" min="0" step="any" className={`${formStyles.input} ${errors?.per_class ? formStyles.inputError : ''}`} placeholder="Calculated automatically" value={values.per_class} onChange={(e) => handlePerClassChange(e.target.value)} disabled={disabled} />
          {Number(values.per_class) > 0 && <span className={modalStyles.hintSm}>Rate: {formatRateAmount(Number(values.per_class), true, values.currency)} / class</span>}
        </FormField>
        {isYearly ? (
          <FormField label="Package End Date" required error={errors?.end_date}>
            <DateField aria-label="Package End Date" error={Boolean(errors?.end_date)} value={values.end_date || ''} onChange={(val) => onChange('end_date', val)} disabled={disabled} />
          </FormField>
        ) : (
          <FormField label="Package End Date">
            <input type="text" readOnly disabled className={`${formStyles.input} ${modalStyles.readonlyDisabled}`} aria-label="Package End Date" value={derivedPackageEndDate ? formatDateDdMmYyyy(derivedPackageEndDate) : 'Calculated from schedule & classes'} />
          </FormField>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import { Package } from '../packages/packageTypes';
import { ClassSession } from '../classes/classTypes';
import { calculatePerClassRate, calculateAnnualPackageMetrics } from '../packages/packageCalculations';
import { computeEffectiveProjectedLastDate } from './projectedLastClassDate';
import { isYearlyPackage, calculateYearlyOccurrencesCount, yearlyExtraClassCount } from '../packages/yearlyPackageCalculations';
import { AnnualPackageMetricsCard } from '../packages/AnnualPackageMetricsCard';
import { EditStudentPackageModeCard } from './EditStudentPackageModeCard';
import { EditStudentPackageFields } from './EditStudentPackageFields';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { getCreditBookingSummary } from '../packages/creditBookingSummary';
import modalStyles from './studentForms.module.css';

export interface PackageFormData {
  package_id?: string;
  mode: 'EDIT_EXISTING' | 'CREATE_NEW';
  plan_type: string;
  currency: string;
  package_price: string;
  per_class: string;
  classes_purchased: string;
  class_duration: string;
  start_date?: string;
  end_date: string;
  next_due_date?: string;
}

interface EditStudentPackageSectionProps {
  existingPackage?: Package | null;
  values: PackageFormData;
  errors?: Record<string, string>;
  onChange: (field: keyof PackageFormData, value: string) => void;
  firstClassDate?: string;
  schedules?: Array<{ day_of_week: string }>;
  studentSessions?: ClassSession[];
  initialScheduleDays?: string[];
  disabled?: boolean;
}

export const EditStudentPackageSection: React.FC<EditStudentPackageSectionProps> = ({
  existingPackage, values, errors = {}, onChange, firstClassDate = '', schedules = [],
  studentSessions = [], initialScheduleDays, disabled = false,
}) => {
  const stuId = existingPackage?.student_id || studentSessions[0]?.student_id || '';
  const consumed = existingPackage ? getStudentClassBalance([existingPackage], studentSessions, stuId).totalConsumed : 0;
  const purchased = Number(values.classes_purchased || existingPackage?.classes_purchased || 0);
  const remaining = Math.max(0, purchased - consumed);
  const bookingSummary = (existingPackage && studentSessions.length > 0 && stuId) ? getCreditBookingSummary(studentSessions, stuId, remaining) : undefined;
  const durLabel = existingPackage?.class_duration ? `${existingPackage.class_duration} min` : 'Not configured';

  const [, setIsManualOverride] = useState(false);
  const prevPriceRef = useRef(values.package_price);
  const prevClassesRef = useRef(values.classes_purchased);

  const startDate = firstClassDate || existingPackage?.start_date || '';
  const recurringDays = schedules.map((s) => s.day_of_week);
  const isYearly = isYearlyPackage(values.plan_type);
  const yearlyOccurrences = isYearly && startDate && values.end_date
    ? calculateYearlyOccurrencesCount(startDate, values.end_date, schedules)
    : 0;
  const yearlyExtra = isYearly && yearlyOccurrences > 0 && studentSessions.length > 0
    ? yearlyExtraClassCount(studentSessions, {
        ...(existingPackage || {}),
        student_id: existingPackage?.student_id || '',
        plan_type: values.plan_type,
        start_date: startDate,
        end_date: values.end_date,
        schedules: schedules.map((s: { day_of_week: string; start_time?: string; end_time?: string }) => (
          { day_of_week: s.day_of_week, start_time: s.start_time || '', end_time: s.end_time || '' }
        )),
      })
    : 0;
  const storedCount = Number(values.classes_purchased || existingPackage?.classes_purchased || existingPackage?.total_classes || 0);
  const yearlyCount = isYearly && yearlyOccurrences > 0
    ? (studentSessions.length > 0 ? yearlyOccurrences + yearlyExtra : Math.max(yearlyOccurrences, storedCount))
    : 0;

  useEffect(() => {
    if (isYearly && yearlyCount > 0 && String(yearlyCount) !== values.classes_purchased) {
      onChange('classes_purchased', String(yearlyCount));
    }
  }, [isYearly, yearlyCount, values.classes_purchased, onChange]);

  const projectedLastDate = !isYearly
    ? computeEffectiveProjectedLastDate({
        startDate, recurringDays, purchased, studentSessions,
        initialDays: initialScheduleDays, initialStartDate: existingPackage?.start_date || '',
      })
    : values.end_date;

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

  const prevProjectedRef = useRef('');
  useEffect(() => {
    if (isYearly || !projectedLastDate) return;
    const shouldAutoFill = !existingPackage || (prevProjectedRef.current !== '' && prevProjectedRef.current !== projectedLastDate);
    prevProjectedRef.current = projectedLastDate;
    if (shouldAutoFill && projectedLastDate !== values.end_date) {
      onChange('end_date', projectedLastDate);
    }
  }, [isYearly, existingPackage, projectedLastDate, values.end_date, onChange]);

  const annualMetrics = isYearly && startDate && recurringDays.length > 0
    ? calculateAnnualPackageMetrics({ startDate, schedules, classesPurchased: purchased, packagePrice: values.package_price })
    : null;

  return (
    <div className={modalStyles.sectionCol}>
      <div className={modalStyles.sectionDivider}>
        <h4 className={modalStyles.sectionHeading}>3. Package & Class Plan</h4>
        <p className={modalStyles.sectionSub}>
          {isYearly ? 'Yearly package class count is calculated automatically from date range and schedule.' : 'Rate per class and projected last class date are calculated automatically.'}
        </p>
      </div>

      <EditStudentPackageModeCard existingPackage={existingPackage} mode={values.mode} consumed={consumed} purchased={purchased} remaining={remaining} bookingSummary={bookingSummary} durLabel={durLabel} disabled={disabled} onModeChange={(m) => onChange('mode', m)} />

      <EditStudentPackageFields values={values} errors={errors} isYearly={isYearly} yearlyCount={yearlyCount} projectedLastDate={projectedLastDate} disabled={disabled} onChange={onChange} onManualRateOverride={() => setIsManualOverride(true)} />

      {annualMetrics && <AnnualPackageMetricsCard metrics={annualMetrics} currency={values.currency} />}
    </div>
  );
};

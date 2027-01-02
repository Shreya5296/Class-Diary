import React, { useState, useEffect } from 'react';
import { Package } from './packageTypes';
import { updatePackageDates } from './packageApi';
import { DateField } from '../../components/forms/DateField';
import { FormField } from '../../components/forms/FormField';
import { Button } from '../../components/buttons/Button';
import { useOptionalAppData, invalidateAppData } from '../../context/AppDataContext';
import { upsertPackageList } from '../students/studentCachePatch';
import modalStyles from '../students/studentForms.module.css';

interface PackageDatesInlineFormProps {
  studentId: string;
  pkg: Package;
  token?: string | null;
  onSaved?: () => Promise<void>;
}

const toIso = (v?: string | null) => (v ? String(v).trim().slice(0, 10) : '');

export const PackageDatesInlineForm: React.FC<PackageDatesInlineFormProps> = ({ studentId, pkg, token, onSaved }) => {
  const appData = useOptionalAppData();
  const [startDate, setStartDate] = useState(() => toIso(pkg.start_date));
  const [endDate, setEndDate] = useState(() => toIso(pkg.end_date || pkg.expiry_date));
  const [nextDueDate, setNextDueDate] = useState(() => toIso(pkg.next_due_date || (pkg as { due_date?: string }).due_date));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStartDate(toIso(pkg.start_date));
    setEndDate(toIso(pkg.end_date || pkg.expiry_date));
    setNextDueDate(toIso(pkg.next_due_date || (pkg as { due_date?: string }).due_date));
    setError(null);
  }, [pkg.package_id, pkg.start_date, pkg.end_date, pkg.expiry_date, pkg.next_due_date]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      setError('Package start date cannot be after package end date.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await updatePackageDates({
        studentId,
        packageId: pkg.package_id || studentId,
        start_date: startDate,
        end_date: endDate,
        next_due_date: nextDueDate,
      }, token);
      if (appData?.dashboardData) {
        appData.updateDashboardCache((prev) => {
          if (!prev) return prev;
          const nextPkgs = upsertPackageList(prev.packages || [], { ...pkg, ...updated, start_date: startDate, end_date: endDate, expiry_date: endDate, next_due_date: nextDueDate });
          return { ...prev, packages: nextPkgs };
        });
      } else {
        invalidateAppData('all');
      }
      if (onSaved) await onSaved();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to update package dates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className={modalStyles.pkgFormCard} aria-label="Package Dates">
      {error && <div className={modalStyles.errorAlert}>{error}</div>}
      <div className={modalStyles.grid180}>
        <FormField label="Package Start Date">
          <DateField value={startDate} onChange={setStartDate} disabled={saving} aria-label="Package Start Date" />
        </FormField>
        <FormField label="Package End Date">
          <DateField value={endDate} onChange={setEndDate} disabled={saving} aria-label="Package End Date" />
        </FormField>
        <FormField label="Next Due Date">
          <DateField value={nextDueDate} onChange={setNextDueDate} disabled={saving} aria-label="Next Due Date" />
        </FormField>
        <div className={modalStyles.pkgHeaderBtns}>
          <Button type="submit" size="sm" variant="secondary" isLoading={saving}>Save Dates</Button>
        </div>
      </div>
    </form>
  );
};

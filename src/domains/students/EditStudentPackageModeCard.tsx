import React from 'react';
import { Package } from '../packages/packageTypes';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import styles from './studentsPage.module.css';

export interface EditStudentPackageModeCardProps {
  existingPackage?: Package | null;
  mode: 'EDIT_EXISTING' | 'CREATE_NEW';
  consumed: number;
  purchased: number;
  remaining: number;
  bookingSummary?: CreditBookingSummary;
  durLabel: string;
  disabled?: boolean;
  onModeChange: (mode: 'EDIT_EXISTING' | 'CREATE_NEW') => void;
}

export const EditStudentPackageModeCard: React.FC<EditStudentPackageModeCardProps> = ({
  existingPackage,
  mode,
  consumed,
  purchased,
  remaining,
  bookingSummary,
  durLabel,
  disabled = false,
  onModeChange,
}) => {
  if (!existingPackage) return null;

  const pkgTitle = existingPackage.package_name || existingPackage.plan_type || 'Package';
  const detailParts = [
    existingPackage.package_id ? existingPackage.package_id.trim() : '',
    existingPackage.start_date ? `Started ${formatDateDdMmYyyy(existingPackage.start_date)}` : '',
  ].filter(Boolean);

  return (
    <div className={styles.pkgModeCard}>
      <div className={styles.pkgModeTitle}>
        Current Package: {pkgTitle}{detailParts.length > 0 ? ` (${detailParts.join(' • ')})` : ''}
      </div>
      <div>
        Classes: <strong>{consumed}</strong> done / <strong>{purchased}</strong> purchased ({bookingSummary ? bookingSummary.headline : `${remaining} remaining`}). Duration: <strong>{durLabel}</strong>.
        {bookingSummary?.noShowNote && <div>{bookingSummary.noShowNote}</div>}
      </div>
      <div className={styles.pkgModeRadios}>
        <label className={styles.pkgModeLabel} data-selected={mode === 'EDIT_EXISTING' ? 'true' : 'false'}>
          <input type="radio" name="pkg_mode" checked={mode === 'EDIT_EXISTING'} onChange={() => onModeChange('EDIT_EXISTING')} disabled={disabled} /> Edit Existing Package
        </label>
        <label className={styles.pkgModeLabel} data-selected={mode === 'CREATE_NEW' ? 'true' : 'false'}>
          <input type="radio" name="pkg_mode" checked={mode === 'CREATE_NEW'} onChange={() => onModeChange('CREATE_NEW')} disabled={disabled} /> Assign New Package
        </label>
      </div>
    </div>
  );
};

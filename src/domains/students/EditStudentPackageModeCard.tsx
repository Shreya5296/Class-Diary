import React from 'react';
import { Package } from '../packages/packageTypes';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import styles from './studentsPage.module.css';

export interface EditStudentPackageModeCardProps {
  existingPackage?: Package | null;
  mode: 'EDIT_EXISTING' | 'CREATE_NEW';
  consumed: number;
  purchased: number;
  remaining: number;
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
        Classes: <strong>{consumed}</strong> done / <strong>{purchased}</strong> purchased ({remaining} remaining). Duration: <strong>{durLabel}</strong>.
      </div>
      <div className={styles.pkgModeRadios}>
        <label className={styles.pkgModeLabel} style={{ fontWeight: mode === 'EDIT_EXISTING' ? 600 : 400 }}>
          <input type="radio" name="pkg_mode" checked={mode === 'EDIT_EXISTING'} onChange={() => onModeChange('EDIT_EXISTING')} disabled={disabled} /> Edit Existing Package
        </label>
        <label className={styles.pkgModeLabel} style={{ fontWeight: mode === 'CREATE_NEW' ? 600 : 400 }}>
          <input type="radio" name="pkg_mode" checked={mode === 'CREATE_NEW'} onChange={() => onModeChange('CREATE_NEW')} disabled={disabled} /> Assign New Package
        </label>
      </div>
    </div>
  );
};

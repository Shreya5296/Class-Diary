import React, { useState, useEffect } from 'react';
import styles from '../../components/overlays/confirmDialog.module.css';
import modalStyles from './classModals.module.css';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { generatePackageClasses, GeneratePackageClassesResult } from './packageClassGeneratorApi';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';

interface GeneratePackageClassesModalProps {
  isOpen: boolean;
  studentId: string;
  studentName?: string;
  token?: string | null;
  onClose: () => void;
  onGenerated: () => void;
}

export const GeneratePackageClassesModal: React.FC<GeneratePackageClassesModalProps> = ({
  isOpen, studentId, studentName, token, onClose, onGenerated,
}) => {
  const appData = useOptionalAppData();
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<GeneratePackageClassesResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    if (!isOpen || !studentId) {
      setPreview(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    setError(null);

    generatePackageClasses(studentId, token, { dryRun: true })
      .then((res) => { if (!cancelled) setPreview(res); })
      .catch((err: unknown) => { if (!cancelled) setError((err as Error)?.message || 'Failed to check package schedule'); })
      .finally(() => { if (!cancelled) setLoadingPreview(false); });

    return () => { cancelled = true; };
  }, [isOpen, studentId, token]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setExecuting(true);
    setError(null);
    try {
      await generatePackageClasses(studentId, token);
      if (appData?.refreshAppData) await appData.refreshAppData(token);
      else { invalidateAppData('dashboard'); onGenerated(); }
      onClose();
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Failed to generate package classes');
    } finally {
      setExecuting(false);
    }
  };

  const count = preview?.count ?? 0;
  const lastDate = preview?.lastClassDate;

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={executing}
      ariaLabelledBy="generate-classes-title"
      backdropClassName={styles.backdrop}
      panelClassName={styles.dialog}
    >
      <h3 id="generate-classes-title" className={styles.title}>Generate Package Classes</h3>

        {loadingPreview && (
          <p className={modalStyles.genMuted}>Checking student package schedule and existing classes…</p>
        )}

        {error && <div role="alert" className={modalStyles.genErr}>{error}</div>}

        {!loadingPreview && preview && count === 0 && (
          <div className={modalStyles.genMsg}>
            <p className={modalStyles.genZeroTitle}><strong>0 new classes to create.</strong></p>
            <p className={modalStyles.genMuted}>
              All package classes ({preview.totalPurchased ?? preview.existingCount ?? 'all'}) are already scheduled in the system. Nothing will be duplicated.
            </p>
          </div>
        )}

        {!loadingPreview && preview && count > 0 && (
          <div className={modalStyles.genMsg}>
            <p className={modalStyles.genLead}>
              Generate dated class sessions for <strong>{studentName || 'this student'}</strong> according to their package schedule:
            </p>
            <div className={modalStyles.genBox}>
              <div>Classes to create: <strong className={modalStyles.genCount}>{count} classes</strong></div>
              {lastDate && (
                <div className={modalStyles.genLastDate}>
                  Last class date: <strong>{formatDateDdMmYyyy(lastDate)}</strong>
                </div>
              )}
            </div>
            <p className={modalStyles.genMuted}>
              Classes will be created as Scheduled (deduct class: false). Existing classes will not be duplicated.
            </p>
          </div>
        )}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={executing}>Cancel</Button>
          {count > 0 && (
            <Button variant="primary" onClick={handleConfirm} disabled={executing || loadingPreview}>
              {executing ? 'Generating…' : `Confirm & Generate (${count})`}
            </Button>
          )}
        </div>
    </ModalPortal>
  );
};

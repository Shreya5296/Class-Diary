import React, { useEffect, useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { FormField } from '../../components/forms/FormField';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import styles from './libraryModals.module.css';

interface LibraryAddSubjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string, headers: string[]) => Promise<void>;
}

export const LibraryAddSubjectModal: React.FC<LibraryAddSubjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [columnsText, setColumnsText] = useState('Grade, Course, Lesson, Link');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setColumnsText('Grade, Course, Lesson, Link');
      setError(null);
      setSaving(false);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const headers = columnsText
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (!cleanName) {
      setError('Subject name is required.');
      return;
    }
    if (headers.length === 0 || headers.length > 12) {
      setError('Provide between 1 and 12 comma-separated column names.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(cleanName, headers);
      onClose();
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Failed to add subject.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} closeDisabled={saving} ariaLabelledBy="add-subject-title">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h2 id="add-subject-title" className={styles.modalTitle}>Add subject</h2>
          <button
            type="button"
            className={styles.modalCloseBtn}
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <div className={styles.modalBody}>
            <FormField id="lib-subject-name" label="Subject name" required>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                className={styles.modalInput}
                autoFocus
              />
            </FormField>
            <FormField id="lib-subject-cols" label="Columns (comma separated)" required>
              <input
                type="text"
                value={columnsText}
                onChange={(e) => setColumnsText(e.target.value)}
                className={styles.modalInput}
              />
            </FormField>
            {error && <p className={styles.modalError} role="alert">{error}</p>}
          </div>
          <div className={styles.modalActions}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving} loadingText="Adding…">
              Add subject
            </Button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};

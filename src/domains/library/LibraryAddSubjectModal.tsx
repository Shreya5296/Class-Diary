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

const AVAILABLE_SUBJECT_FIELDS = ['Grade', 'Level', 'Course', 'Lesson', 'Deck Link', 'Extra link', 'Homework'] as const;
const DEFAULT_SUBJECT_FIELDS = ['Grade', 'Course', 'Lesson', 'Deck Link'];

export const LibraryAddSubjectModal: React.FC<LibraryAddSubjectModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [selectedFields, setSelectedFields] = useState<string[]>(DEFAULT_SUBJECT_FIELDS);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSelectedFields(DEFAULT_SUBJECT_FIELDS);
      setError(null);
      setSaving(false);
    }
  }, [isOpen]);

  const toggleField = (field: string) => {
    setSelectedFields((prev) => {
      const next = prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field];
      return AVAILABLE_SUBJECT_FIELDS.filter((f) => next.includes(f));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Subject name is required.');
      return;
    }
    if (selectedFields.length === 0) {
      setError('Select at least one field.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(cleanName, selectedFields);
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
            <FormField id="lib-subject-cols" label="Fields" required>
              <div className={styles.fieldChecklist}>
                {AVAILABLE_SUBJECT_FIELDS.map((field) => (
                  <label key={field} className={styles.fieldCheckItem}>
                    <input
                      type="checkbox"
                      checked={selectedFields.includes(field)}
                      onChange={() => toggleField(field)}
                    />
                    <span>{field}</span>
                  </label>
                ))}
              </div>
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

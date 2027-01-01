import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { FormField } from '../../components/forms/FormField';
import formStyles from '../../components/forms/forms.module.css';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { findLessonColumnIndex, hasLinkColumn } from './libraryFilters';
import {
  buildInitialRowValues,
  buildLibraryRowFields,
  LibraryRowFieldDef,
  LibraryRowFormMode,
  partitionLibraryRowFields,
} from './libraryRowFormFields';
import { LibraryCell } from './libraryTypes';
import styles from './libraryModals.module.css';

interface LibraryRowFormModalProps {
  isOpen: boolean;
  mode: LibraryRowFormMode;
  tabName: string;
  headers: string[];
  courseOptions: string[];
  prefillCourse?: string;
  initialRow?: LibraryCell[];
  initialLinks?: (string | null)[];
  onClose: () => void;
  onSubmit: (values: Record<string, string>, lessonLink?: string) => Promise<void>;
}

export const LibraryRowFormModal: React.FC<LibraryRowFormModalProps> = ({
  isOpen, mode, tabName, headers, courseOptions, prefillCourse,
  initialRow, initialLinks, onClose, onSubmit,
}) => {
  const fields = useMemo(() => buildLibraryRowFields(headers, mode), [headers, mode]);
  const { primaryFields, moreFields } = useMemo(() => partitionLibraryRowFields(fields), [fields]);
  const showRichLessonLink = useMemo(() => !hasLinkColumn(headers) && findLessonColumnIndex(headers) !== -1, [headers]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [lessonLink, setLessonLink] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setValues(buildInitialRowValues(headers, initialRow, prefillCourse));
    const lessonIdx = findLessonColumnIndex(headers);
    setLessonLink(lessonIdx !== -1 && initialLinks?.[lessonIdx] ? String(initialLinks[lessonIdx]) : '');
    setShowMore(false); setError(null); setSaving(false);
  }, [isOpen, headers, initialRow, initialLinks, prefillCourse]);

  const title = mode === 'edit' ? `Edit row in ${tabName}` : mode === 'add-course' ? `Add course to ${tabName}` : `Add lesson to ${tabName}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) {
      if (f.required && !(values[f.header] || '').trim()) {
        setError(`${f.label} is required.`);
        return;
      }
    }
    if (!Object.values(values).some((v) => v.trim() !== '')) {
      setError('At least one field must be filled.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(values, showRichLessonLink ? lessonLink.trim() : undefined);
      onClose();
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Failed to save row.');
    } finally {
      setSaving(false);
    }
  };

  const renderField = (f: LibraryRowFieldDef) => (
    <FormField key={f.header} id={`lib-field-${f.header}`} label={f.label} required={f.required} optional={!f.required}>
      {mode === 'add-lesson' && f.isCourse && courseOptions.length > 0 ? (
        <select
          value={values[f.header] ?? ''}
          onChange={(e) => setValues((prev) => ({ ...prev, [f.header]: e.target.value }))}
          className={`${formStyles.select} ${styles.modalSelect}`}
        >
          <option value="">Select course...</option>
          {courseOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      ) : (
        <input
          type={f.type}
          inputMode={f.type === 'url' ? 'url' : f.type === 'number' ? 'numeric' : undefined}
          value={values[f.header] ?? ''}
          list={f.isCourse ? 'lib-course-datalist' : undefined}
          placeholder={f.isCourse ? 'Select course...' : undefined}
          autoFocus={mode === 'add-course' && f.isCourse}
          onChange={(e) => setValues((prev) => ({ ...prev, [f.header]: e.target.value }))}
          className={styles.modalInput}
        />
      )}
    </FormField>
  );

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} closeDisabled={saving} ariaLabelledBy="row-form-title">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h2 id="row-form-title" className={styles.modalTitle}>{title}</h2>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} disabled={saving} aria-label="Close modal">×</button>
        </div>
        <form onSubmit={handleSubmit} className={styles.modalForm}>
          <div className={styles.modalBody}>
            {primaryFields.map(renderField)}
            {showRichLessonLink && (
              <FormField id="lib-field-lesson-link" label="Lesson link (URL)" optional>
                <input type="url" inputMode="url" value={lessonLink} onChange={(e) => setLessonLink(e.target.value)} className={styles.modalInput} />
              </FormField>
            )}
            {moreFields.length > 0 && (
              <button type="button" className={styles.moreOptionsBtn} aria-expanded={showMore} onClick={() => setShowMore((s) => !s)}>
                {showMore ? 'Hide more options' : `More options (${moreFields.length})`}
              </button>
            )}
            {showMore && moreFields.map(renderField)}
            <datalist id="lib-course-datalist">
              {courseOptions.map((c) => <option key={c} value={c} />)}
            </datalist>
            {error && <p className={styles.modalError} role="alert">{error}</p>}
          </div>
          <div className={styles.modalActions}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving} loadingText="Saving…">Save</Button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
};

import React, { useState } from 'react';
import { ClassSession } from './classTypes';
import { updateSessionNotes } from './classApi';
import { FormField } from '../../components/forms/FormField';
import { Button } from '../../components/buttons/Button';
import formStyles from '../../components/forms/forms.module.css';
import dialogStyles from '../../components/overlays/confirmDialog.module.css';
import styles from './classModals.module.css';

export interface EditSessionNotesModalProps {
  session: ClassSession;
  token?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (sessionId?: string, updatedNotes?: string) => Promise<void> | void;
}

export const EditSessionNotesModal: React.FC<EditSessionNotesModalProps> = ({
  session, token, isOpen, onClose, onSaved,
}) => {
  const initialNotes = session.session_notes || session.notes || '';
  const [notes, setNotes] = useState(initialNotes);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const trimmed = notes.trim();
      await updateSessionNotes(session.session_id, trimmed, token);
      await onSaved(session.session_id, trimmed);
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save session notes');
    } finally {
      setIsSaving(false);
    }
  };

  const dateStr = session.schedule_date || session.class_date || '';
  const timeStr = session.schedule_time || session.start_time || '';

  return (
    <div className={dialogStyles.backdrop} onClick={() => { if (!isSaving) onClose(); }}>
      <div className={`${dialogStyles.dialog} ${styles.notesDialog}`} onClick={(e) => e.stopPropagation()}>
        <div className={styles.notesHeader}>
          <div>
            <h3 className={dialogStyles.title}>Session Notes</h3>
            <p className={styles.notesSub}>{session.student_name || session.student_id} • {dateStr} {timeStr}</p>
          </div>
          <Button variant="ghost" size="sm" type="button" onClick={onClose} disabled={isSaving} aria-label="Close modal">✕</Button>
        </div>

        {error && <div className={styles.notesErr}>⚠️ {error}</div>}

        <form onSubmit={handleSave}>
          <FormField label="Session Notes">
            <textarea
              className={`${formStyles.textarea} ${styles.notesTextarea}`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record lesson coverage, story/topic covered, concept remarks, or contextual cancellation reasons..."
              disabled={isSaving}
              aria-label="Session Notes"
            />
          </FormField>

          <div className={styles.notesFooter}>
            <Button variant="outline" size="sm" type="button" onClick={() => setNotes('')} disabled={isSaving || !notes}>
              Clear Notes
            </Button>
            <div className={styles.notesActions}>
              <Button variant="secondary" size="sm" type="button" onClick={onClose} disabled={isSaving}>Cancel</Button>
              <Button variant="primary" size="sm" type="submit" isLoading={isSaving}>Save Notes</Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

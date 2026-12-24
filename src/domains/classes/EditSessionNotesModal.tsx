import React, { useState } from 'react';
import { ClassSession } from './classTypes';
import { updateSessionNotes } from './classApi';
import { FormField } from '../../components/forms/FormField';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { formatClassDate } from './sessionNotesFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import formStyles from '../../components/forms/forms.module.css';
import dialogStyles from '../../components/overlays/confirmDialog.module.css';
import styles from './classModals.module.css';

interface EditSessionNotesModalProps {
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
  const trimmedNotes = notes.trim();
  const isNoteEmpty = trimmedNotes.length === 0;
  const hadInitialNote = initialNotes.trim().length > 0;

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = notes.trim();
    if (!trimmed) {
      setError('Session note cannot be empty.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await updateSessionNotes(session.session_id, trimmed, token);
      await onSaved(session.session_id, trimmed);
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to save session notes');
    } finally {
      setIsSaving(false);
    }
  };

  const rawDate = session.schedule_date || session.class_date || session.scheduled_start || '';
  const rawTime = session.schedule_time || session.start_time || '';
  const whenLabel = [rawDate ? formatClassDate(rawDate) : '', rawTime ? formatTimeTo12Hour(rawTime) : ''].filter(Boolean).join(' ');

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isSaving}
      backdropClassName={dialogStyles.backdrop}
      panelClassName={`${dialogStyles.dialog} ${styles.notesDialog}`}
    >
      <div className={styles.notesHeader}>
          <div>
            <h3 className={dialogStyles.title}>Session Notes</h3>
            <p className={styles.notesSub}>{session.student_name || session.student_id}{whenLabel ? ` • ${whenLabel}` : ''}</p>
          </div>
          <Button variant="ghost" size="sm" type="button" onClick={onClose} disabled={isSaving} aria-label="Close modal">✕</Button>
        </div>

        {error && <div className={styles.notesErr}>⚠️ {error}</div>}

        <form onSubmit={handleSave}>
          <FormField label="Session Notes">
            <textarea
              className={`${formStyles.textarea} ${styles.notesTextarea}`}
              value={notes}
              onChange={(e) => { setNotes(e.target.value); if (error) setError(null); }}
              placeholder="Record lesson coverage, story/topic covered, concept remarks, or Not Attended reasons..."
              disabled={isSaving}
              aria-label="Session Notes"
            />
          </FormField>

          {hadInitialNote && isNoteEmpty && !error && (
            <p role="status" className={styles.notesHint}>Session note cannot be empty.</p>
          )}

          <div className={styles.notesFooter}>
            <Button variant="outline" type="button" onClick={() => setNotes('')} disabled={isSaving || !notes}>
              Clear Notes
            </Button>
            <div className={styles.notesActions}>
              <Button variant="secondary" type="button" onClick={onClose} disabled={isSaving}>Cancel</Button>
              <Button variant="primary" type="submit" isLoading={isSaving} disabled={isNoteEmpty || isSaving}>Save Notes</Button>
            </div>
          </div>
        </form>
    </ModalPortal>
  );
};

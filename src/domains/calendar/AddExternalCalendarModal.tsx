import React, { useState, useEffect } from 'react';
import { Button } from '../../components/buttons/Button';
import { DEFAULT_EXTERNAL_COLOUR_KEY, EXTERNAL_CALENDAR_PALETTE } from '../externalCalendar/externalCalendarPalette';
import { AddExternalCalendarInput, ExternalColourKey } from '../externalCalendar/externalCalendarTypes';
import formStyles from '../../components/forms/forms.module.css';
import styles from './externalCalendar.module.css';

interface AddExternalCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (input: AddExternalCalendarInput) => Promise<unknown>;
}

export const AddExternalCalendarModal: React.FC<AddExternalCalendarModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [colourKey, setColourKey] = useState<ExternalColourKey>(DEFAULT_EXTERNAL_COLOUR_KEY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setFeedUrl('');
    setColourKey(DEFAULT_EXTERNAL_COLOUR_KEY);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, saving]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = feedUrl.trim();
    if (!trimmedName) { setError('Please enter a calendar name.'); return; }
    if (!trimmedUrl) { setError('Please paste an .ics link.'); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: trimmedName, colour_key: colourKey, feed_url: trimmedUrl });
      onClose();
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Could not link external calendar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="extcal-add-title"
      onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}
    >
      <div className={styles.dialog}>
        <h2 id="extcal-add-title" className={styles.dialogTitle}>Link External Calendar</h2>
        <form className={styles.form} onSubmit={handleSubmit}>
          <div>
            <label htmlFor="extcal-name" className={formStyles.label}>Name</label>
            <input
              id="extcal-name"
              type="text"
              className={formStyles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bambinos"
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="extcal-url" className={formStyles.label}>.ics link</label>
            <input
              id="extcal-url"
              type="url"
              className={formStyles.input}
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
              placeholder="https://example.com/calendar.ics"
              autoComplete="off"
              disabled={saving}
            />
          </div>
          <div>
            <span className={formStyles.label}>Colour</span>
            <div className={styles.swatchRow} role="radiogroup" aria-label="Calendar colour">
              {EXTERNAL_CALENDAR_PALETTE.map((swatch) => {
                const selected = colourKey === swatch.key;
                return (
                  <button
                    key={swatch.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`${styles.swatchBtn} ${styles[`tone_${swatch.key}`]} ${selected ? styles.swatchBtnSelected : ''}`.trim()}
                    onClick={() => setColourKey(swatch.key)}
                    disabled={saving}
                  >
                    <span className={styles.colourDot} aria-hidden="true" />
                    {swatch.label}
                  </button>
                );
              })}
            </div>
          </div>
          {error && <p className={styles.errorText} role="alert">{error}</p>}
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving} loadingText="Linking…">Save</Button>
          </div>
        </form>
      </div>
    </div>
  );
};

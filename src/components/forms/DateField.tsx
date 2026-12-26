import React, { useState, useEffect, useRef } from 'react';
import formStyles from './forms.module.css';
import styles from './DateField.module.css';

interface DateFieldProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  'aria-label'?: string;
  placeholder?: string;
  min?: string;
  max?: string;
}

const FULL_DATE_RE = /^(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}-\d{2}-\d{2})$/;
const INVALID_DATE_MSG = 'Invalid date. Enter a valid DD/MM/YYYY date.';

function isValidYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatIsoToDmy(iso?: string): string {
  const match = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

export function parseDateInputToIso(raw: string): string | null {
  const clean = raw.trim();
  const dmy = clean.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) {
    return isValidYmd(Number(dmy[3]), Number(dmy[2]), Number(dmy[1])) ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : null;
  }
  const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return isValidYmd(Number(iso[1]), Number(iso[2]), Number(iso[3])) ? clean : null;
  return null;
}

export const DateField: React.FC<DateFieldProps> = ({
  id, value, onChange, disabled = false, required = false, error = false,
  'aria-label': ariaLabel = 'Date', placeholder = 'DD/MM/YYYY', min, max,
}) => {
  const [text, setText] = useState(() => formatIsoToDmy(value));
  const [invalidError, setInvalidError] = useState<string | null>(null);
  const lastEmittedRef = useRef(value);
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value !== lastEmittedRef.current) {
      lastEmittedRef.current = value;
      setText(formatIsoToDmy(value));
      setInvalidError(null);
    }
  }, [value]);

  const emitValue = (next: string) => {
    lastEmittedRef.current = next;
    if (next !== value) onChange(next);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setInvalidError(null);
      emitValue('');
      return;
    }
    const iso = parseDateInputToIso(trimmed);
    if (iso) {
      setInvalidError(null);
      emitValue(iso);
      return;
    }
    emitValue('');
    setInvalidError(FULL_DATE_RE.test(trimmed) ? INVALID_DATE_MSG : null);
  };

  const handleBlur = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setInvalidError(null);
      setText('');
      emitValue('');
      return;
    }
    const iso = parseDateInputToIso(trimmed);
    if (iso) {
      setInvalidError(null);
      emitValue(iso);
      setText(formatIsoToDmy(iso));
    } else {
      setInvalidError(INVALID_DATE_MSG);
      emitValue('');
    }
  };

  const openPicker = () => {
    const el = nativeRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (disabled || !el) return;
    if (typeof el.showPicker === 'function') {
      try { el.showPicker(); return; } catch { /* fallback below */ }
    }
    el.focus();
    el.click();
  };

  const hasError = Boolean(error || invalidError);
  return (
    <div className={styles.dateFieldRoot}>
      <div className={styles.dateFieldWrap}>
        <input
          id={id} type="text" inputMode="numeric" value={text}
          onChange={handleTextChange} onBlur={handleBlur}
          disabled={disabled} required={required} placeholder={placeholder}
          aria-label={ariaLabel} aria-invalid={hasError || undefined}
          className={`${formStyles.input} ${styles.dateTextInput} ${hasError ? formStyles.inputError : ''}`.trim()}
        />
        <button type="button" className={styles.calendarBtn} onClick={openPicker} disabled={disabled} aria-label="Choose date" title="Choose date">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
        </button>
        <input
          ref={nativeRef} type="date" tabIndex={-1} aria-hidden="true"
          value={value} min={min} max={max} disabled={disabled}
          onChange={(e) => { setInvalidError(null); setText(formatIsoToDmy(e.target.value)); emitValue(e.target.value); }}
          className={styles.hiddenDateInput}
        />
      </div>
      {invalidError && <span role="alert" className={formStyles.errorText}>{invalidError}</span>}
    </div>
  );
};

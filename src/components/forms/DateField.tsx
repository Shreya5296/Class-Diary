import React, { useState, useEffect, useRef } from 'react';
import formStyles from './forms.module.css';
import styles from './DateField.module.css';

export interface DateFieldProps {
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

function isValidYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatIsoToDmy(iso?: string): string {
  const clean = String(iso || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parseDateInputToIso(raw: string): string | null {
  const clean = raw.trim();
  const dmy = clean.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    return isValidYmd(year, month, day) ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : null;
  }
  const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return isValidYmd(year, month, day) ? clean : null;
  }
  return null;
}

export const DateField: React.FC<DateFieldProps> = ({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  error = false,
  'aria-label': ariaLabel = 'Date',
  placeholder = 'DD-MM-YYYY',
  min,
  max,
}) => {
  const [text, setText] = useState(() => formatIsoToDmy(value));
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(formatIsoToDmy(value));
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);
    if (!raw.trim()) {
      onChange('');
      return;
    }
    const iso = parseDateInputToIso(raw);
    if (iso) onChange(iso);
  };

  const handleBlur = () => {
    const iso = parseDateInputToIso(text);
    if (iso) {
      if (iso !== value) onChange(iso);
      setText(formatIsoToDmy(iso));
    } else if (!text.trim()) {
      setText('');
    } else {
      setText(formatIsoToDmy(value));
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

  return (
    <div className={styles.dateFieldWrap}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={handleTextChange}
        onBlur={handleBlur}
        disabled={disabled}
        required={required}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`${formStyles.input} ${styles.dateTextInput} ${error ? formStyles.inputError : ''}`.trim()}
      />
      <button
        type="button"
        className={styles.calendarBtn}
        onClick={openPicker}
        disabled={disabled}
        aria-label="Choose date"
        title="Choose date"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={styles.hiddenDateInput}
      />
    </div>
  );
};

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import styles from './passwordField.module.css';

export function shouldAutoFocusField(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

interface PasswordFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  focusOnMount?: boolean;
  showLabel?: string;
  hideLabel?: string;
}

export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(({
  value,
  onChange,
  disabled = false,
  placeholder = 'Administrator Access Key',
  invalid = false,
  describedBy,
  focusOnMount = true,
  showLabel,
  hideLabel,
}, ref) => {
  const [showKey, setShowKey] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

  useEffect(() => {
    if (focusOnMount && !disabled && shouldAutoFocusField()) {
      inputRef.current?.focus();
    }
  }, [focusOnMount, disabled]);

  const defaultToggleLabel = showKey ? 'Hide access key' : 'Show access key';
  const toggleLabel = showKey ? (hideLabel ?? defaultToggleLabel) : (showLabel ?? defaultToggleLabel);

  return (
    <div className={styles.passwordWrap}>
      <input
        ref={inputRef}
        type={showKey ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={styles.passwordInput}
      />
      <button
        type="button"
        className={styles.eyeBtn}
        onClick={() => setShowKey((prev) => !prev)}
        aria-label={toggleLabel}
        aria-pressed={showKey}
        title={toggleLabel}
      >
        {showKey ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
});
PasswordField.displayName = 'PasswordField';

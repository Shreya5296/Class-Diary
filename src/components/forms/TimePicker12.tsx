import React, { useState, useEffect } from 'react';
import styles from './TimePicker12.module.css';

interface TimePicker12Props {
  id?: string;
  value?: string;
  onChange: (value24: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

interface ParsedTime {
  hour: string;
  minute: string;
  period: 'AM' | 'PM' | '';
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function parse24HourTime(timeStr?: string): ParsedTime {
  if (!timeStr || !timeStr.includes(':')) {
    return { hour: '', minute: '', period: '' };
  }
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h)) return { hour: '', minute: '', period: '' };
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  const mVal = isNaN(m) ? 0 : m;
  const roundedM = Math.min(55, Math.max(0, Math.round(mVal / 5) * 5));
  return {
    hour: String(h12).padStart(2, '0'),
    minute: String(roundedM).padStart(2, '0'),
    period,
  };
}

function to24HourTime(hourStr: string, minuteStr: string, period: 'AM' | 'PM'): string {
  let h = parseInt(hourStr, 10) || 12;
  const m = parseInt(minuteStr, 10) || 0;
  if (period === 'PM' && h < 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TimePicker12: React.FC<TimePicker12Props> = ({
  id, value, onChange, disabled = false, 'aria-label': ariaLabel, className,
}) => {
  const hasValue = Boolean(value && value.includes(':'));
  const parsed = parse24HourTime(value);
  const [draft, setDraft] = useState<ParsedTime>(parsed);

  useEffect(() => {
    setDraft(parse24HourTime(value));
  }, [value]);

  const active = hasValue ? parsed : draft;

  const updatePart = (patch: Partial<ParsedTime>) => {
    const next: ParsedTime = { ...active, ...patch };
    if (next.hour && next.minute && next.period) {
      onChange(to24HourTime(next.hour, next.minute, next.period));
    } else {
      setDraft(next);
    }
  };

  return (
    <div id={id} className={`${styles.timePickerContainer} ${className || ''}`} aria-label={ariaLabel}>
      <select
        className={styles.select}
        value={active.hour}
        onChange={(e) => updatePart({ hour: e.target.value })}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} hour` : 'Hour'}
      >
        <option value="" disabled>--</option>
        {HOURS.map((h) => (<option key={h} value={h}>{h}</option>))}
      </select>
      <span className={styles.separator}>:</span>
      <select
        className={styles.select}
        value={active.minute}
        onChange={(e) => updatePart({ minute: e.target.value })}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} minute` : 'Minute'}
      >
        <option value="" disabled>--</option>
        {MINUTES.map((m) => (<option key={m} value={m}>{m}</option>))}
      </select>
      <select
        className={styles.periodSelect}
        value={active.period}
        onChange={(e) => updatePart({ period: e.target.value as 'AM' | 'PM' })}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} period` : 'AM or PM'}
      >
        <option value="" disabled>--</option>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

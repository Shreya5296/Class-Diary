import React from 'react';
import styles from './TimePicker12.module.css';

interface TimePicker12Props {
  id?: string;
  value?: string;
  onChange: (value24: string) => void;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function parse24HourTime(timeStr?: string): { hour: string; minute: string; period: 'AM' | 'PM' } {
  if (!timeStr || !timeStr.includes(':')) {
    return { hour: '12', minute: '00', period: 'PM' };
  }
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h)) h = 12;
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
  id,
  value,
  onChange,
  disabled = false,
  'aria-label': ariaLabel,
  className,
}) => {
  const parsed = parse24HourTime(value);

  const handleHourChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(to24HourTime(e.target.value, parsed.minute, parsed.period));
  };

  const handleMinuteChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(to24HourTime(parsed.hour, e.target.value, parsed.period));
  };

  const handlePeriodChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onChange(to24HourTime(parsed.hour, parsed.minute, e.target.value as 'AM' | 'PM'));
  };

  return (
    <div id={id} className={`${styles.timePickerContainer} ${className || ''}`} aria-label={ariaLabel}>
      <select
        className={styles.select}
        value={parsed.hour}
        onChange={handleHourChange}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} hour` : 'Hour'}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className={styles.separator}>:</span>
      <select
        className={styles.select}
        value={parsed.minute}
        onChange={handleMinuteChange}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} minute` : 'Minute'}
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        className={styles.periodSelect}
        value={parsed.period}
        onChange={handlePeriodChange}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel} period` : 'AM or PM'}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

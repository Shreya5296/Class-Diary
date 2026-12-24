import React from 'react';
import styles from './calendarStatusLegend.module.css';

interface CalendarStatusLegendProps {
  className?: string;
}

const ITEMS = [
  { key: 'upcoming', label: 'Upcoming', swatchClass: styles.swatchUpcoming },
  { key: 'attended', label: 'Attended', swatchClass: styles.swatchAttended },
  { key: 'notAttended', label: 'Not Attended / Cancelled', swatchClass: styles.swatchCancelled },
  { key: 'unrecorded', label: 'Unrecorded', swatchClass: styles.swatchUnrecorded },
] as const;

export const CalendarStatusLegend: React.FC<CalendarStatusLegendProps> = ({ className }) => (
  <div className={`${styles.legend} ${className || ''}`.trim()} aria-label="Calendar status legend">
    {ITEMS.map((item) => (
      <span key={item.key} className={styles.item}>
        <span className={`${styles.swatch} ${item.swatchClass}`} aria-hidden="true" />
        {item.label}
      </span>
    ))}
  </div>
);

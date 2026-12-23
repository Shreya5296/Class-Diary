import React from 'react';
import styles from './mergedSchedule.module.css';

interface NowDividerProps {
  timeLabel: string;
}

export const NowDivider: React.FC<NowDividerProps> = ({ timeLabel }) => (
  <div
    className={styles.nowDivider}
    role="separator"
    aria-label={`Now, ${timeLabel}`}
    data-testid="now-divider"
  >
    <span className={styles.nowDot} aria-hidden="true" />
    <span className={styles.nowLabel}>{`NOW · ${timeLabel}`}</span>
    <span className={styles.nowLine} aria-hidden="true" />
  </div>
);

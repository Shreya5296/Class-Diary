import React from 'react';
import styles from './mergedSchedule.module.css';

interface ScheduleTimeGutterProps {
  startLabel: string;
  endLabel?: string;
}

export const ScheduleTimeGutter: React.FC<ScheduleTimeGutterProps> = ({ startLabel, endLabel }) => (
  <div className={styles.timeGutter}>
    <span className={styles.startTime}>{startLabel}</span>
    {endLabel && <span className={styles.endTime}>{endLabel}</span>}
  </div>
);

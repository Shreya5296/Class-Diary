import React from 'react';
import { extractInitials } from '../../auth/userProfileStorage';
import { useLiveHeaderTime } from '../../layout/useLiveHeaderTime';
import styles from './studentWelcomeCard.module.css';

interface StudentWelcomeCardProps {
  studentName: string;
}

export const StudentWelcomeCard: React.FC<StudentWelcomeCardProps> = ({ studentName }) => {
  const firstName = studentName.trim().split(/\s+/)[0] || 'Student';
  const initials = extractInitials(studentName);
  const { dateStr, timeStr, tzAbbr = 'IST' } = useLiveHeaderTime();

  return (
    <div className={styles.welcomeCard} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true">
      <div className={styles.welcomeBody}>
        <div className={styles.avatarCircle} aria-hidden="true">
          <span className={styles.avatarInitials}>{initials}</span>
        </div>

        <div className={styles.contentColumn}>
          <h2 className={styles.greetingTitle}>
            Welcome back, <span className={styles.userName}>{`${firstName}!`}</span>
          </h2>
          <div className={styles.clockLine} aria-label="Current date, time, and timezone">
            <span className={styles.clockDate}>{dateStr}</span>
            <span className={styles.clockSep} aria-hidden="true">·</span>
            <span className={styles.clockTime}>{timeStr}</span>
            <span className={styles.clockTz}>{tzAbbr}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

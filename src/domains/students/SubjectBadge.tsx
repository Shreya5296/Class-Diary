import React from 'react';
import styles from './studentControls.module.css';

export interface SubjectBadgeProps {
  subject: string;
  disabled?: boolean;
  onRemove: (subject: string, e: React.MouseEvent) => void;
}

export const SubjectBadge: React.FC<SubjectBadgeProps> = ({
  subject,
  disabled,
  onRemove,
}) => (
  <span className={styles.subjBadge}>
    {subject}
    {!disabled && (
      <button
        type="button"
        aria-label={`Remove ${subject}`}
        onClick={(e) => onRemove(subject, e)}
        className={styles.subjRemoveBtn}
      >
        ✕
      </button>
    )}
  </span>
);

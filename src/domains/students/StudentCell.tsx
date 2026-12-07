import React from 'react';
import { Student } from './studentTypes';
import styles from './studentControls.module.css';

export interface StudentCellProps {
  student: Student;
  onSelect?: (student: Student) => void;
  statusBadge?: 'active' | 'inactive' | 'hold';
}

const STATUS_LABEL = {
  active: 'Active',
  inactive: 'Inactive',
  hold: 'On Hold',
} as const;

const STATUS_CLASS = {
  active: styles.statusPillActive,
  inactive: styles.statusPillInactive,
  hold: styles.statusPillHold,
} as const;

export const StudentCell: React.FC<StudentCellProps> = ({ student, onSelect, statusBadge }) => {
  const name = student.student_name || student.full_name || 'Unnamed Student';
  const initial = name.charAt(0).toUpperCase();

  return (
    <div className={styles.cellWrap}>
      <div className={styles.cellAvatar}>{initial}</div>
      <div className={styles.cellTextWrap}>
        <span
          onClick={(e) => {
            if (onSelect) {
              e.stopPropagation();
              onSelect(student);
            }
          }}
          title={name}
          className={`${styles.cellName} ${onSelect ? styles.cellNameClickable : ''}`.trim()}
        >
          {name}
        </span>
        <div className={styles.cellMetaRow}>
          <span className={styles.cellMonoId}>{student.student_id}</span>
          {statusBadge && (
            <span data-testid="student-row-status-pill" className={`${styles.cellStatusPill} ${STATUS_CLASS[statusBadge]}`}>
              {STATUS_LABEL[statusBadge]}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import styles from './studentControls.module.css';

interface StudentCellProps {
  student: Student;
  onSelect?: (student: Student) => void;
}

export const StudentCell: React.FC<StudentCellProps> = ({ student, onSelect }) => {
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
        <span className={styles.cellMonoId}>{formatDisplayStudentId(student.student_id)}</span>
      </div>
    </div>
  );
};

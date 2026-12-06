import React, { useState, useRef, useEffect } from 'react';
import { Student } from '../students/studentTypes';
import formStyles from '../../components/forms/forms.module.css';
import styles from './financesPage.module.css';

export interface SearchableStudentSelectProps {
  students: Student[];
  selectedStudentId: string;
  onChange: (studentId: string) => void;
  error?: string;
  disabled?: boolean;
}

export const SearchableStudentSelect: React.FC<SearchableStudentSelectProps> = ({
  students, selectedStudentId, onChange, error, disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedStudent = students.find((s) => s.student_id === selectedStudentId);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = students.filter((s) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const name = (s.student_name || s.full_name || '').toLowerCase();
    return name.includes(q) || s.student_id.toLowerCase().includes(q);
  });

  const handleSelect = (s: Student) => {
    onChange(s.student_id);
    setQuery('');
    setIsOpen(false);
  };

  const displayValue = isOpen
    ? query
    : selectedStudent
    ? `${selectedStudent.student_name || selectedStudent.full_name || 'Unnamed'} — ${selectedStudent.student_id}`
    : '';

  return (
    <div ref={containerRef} className={styles.selectWrap}>
      <div className={styles.selectInputWrap}>
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label="Select or search student..."
          placeholder="Select or search student..."
          className={`${formStyles.input} ${error ? formStyles.inputError : ''}`}
          style={{ paddingRight: '2.5rem' }}
          disabled={disabled}
          value={displayValue}
          onFocus={() => { setQuery(''); setIsOpen(true); }}
          onChange={(e) => { setQuery(e.target.value); if (!isOpen) setIsOpen(true); }}
        />
        <div className={styles.selectCaret}>▼</div>
      </div>

      {isOpen && (
        <div role="listbox" className={styles.selectDropdown}>
          {filtered.length === 0 ? (
            <div className={styles.selectEmpty}>No matching students found</div>
          ) : (
            filtered.map((s) => {
              const isSelected = s.student_id === selectedStudentId;
              const name = s.student_name || s.full_name || 'Unnamed';
              return (
                <div
                  key={s.student_id}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(s)}
                  className={`${styles.selectOption} ${isSelected ? styles.selectOptionActive : ''}`.trim()}
                >
                  <span style={{ fontWeight: 500 }}>
                    {name} — <span className={styles.cellIdMono}>{s.student_id}</span>
                  </span>
                  {s.subject && <span className={styles.cellSub}>{s.subject}</span>}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

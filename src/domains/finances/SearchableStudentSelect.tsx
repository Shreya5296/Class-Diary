import React, { useState, useRef, useEffect, useId, useMemo } from 'react';
import { Student } from '../students/studentTypes';
import formStyles from '../../components/forms/forms.module.css';
import styles from './financesPage.module.css';

interface SearchableStudentSelectProps {
  students: Student[];
  selectedStudentId: string;
  onChange: (studentId: string) => void;
  error?: string;
  disabled?: boolean;
}

export function filterStudentsByQuery(students: Student[], query: string): Student[] {
  const q = query.trim().toLowerCase();
  if (!q) return students;
  return students.filter((s) => {
    const name = `${s.student_name || ''} ${s.full_name || ''}`.toLowerCase();
    return name.includes(q) || s.student_id.toLowerCase().includes(q);
  });
}

export function nextActiveIndex(current: number, key: 'ArrowDown' | 'ArrowUp', length: number): number {
  if (length <= 0) return -1;
  if (key === 'ArrowDown') return current < 0 ? 0 : (current + 1) % length;
  return current <= 0 ? length - 1 : current - 1;
}

export const SearchableStudentSelect: React.FC<SearchableStudentSelectProps> = ({
  students, selectedStudentId, onChange, error, disabled = false,
}) => {
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedStudent = students.find((s) => s.student_id === selectedStudentId);

  const filtered = useMemo(() => filterStudentsByQuery(students, query), [students, query]);
  const safeActiveIndex = filtered.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), filtered.length - 1);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const openDropdown = () => {
    const selIdx = students.findIndex((s) => s.student_id === selectedStudentId);
    setQuery('');
    setActiveIndex(selIdx >= 0 ? selIdx : 0);
    setIsOpen(true);
  };

  const handleSelect = (s: Student) => {
    onChange(s.student_id);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) { openDropdown(); return; }
      setActiveIndex((prev) => nextActiveIndex(prev, e.key as 'ArrowDown' | 'ArrowUp', filtered.length));
    } else if (e.key === 'Enter' && isOpen) {
      if (safeActiveIndex >= 0 && filtered[safeActiveIndex]) {
        e.preventDefault();
        handleSelect(filtered[safeActiveIndex]);
      }
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      setIsOpen(false);
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const displayValue = isOpen
    ? query
    : selectedStudent
    ? `${selectedStudent.student_name || selectedStudent.full_name || 'Unnamed'} — ${selectedStudent.student_id}`
    : '';
  const activeOptionId = isOpen && safeActiveIndex >= 0 ? `${listboxId}-opt-${safeActiveIndex}` : undefined;

  return (
    <div ref={containerRef} className={styles.selectWrap}>
      <div className={styles.selectInputWrap}>
        <input
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-label="Select or search student..."
          placeholder="Select or search student..."
          className={`${formStyles.input} ${error ? formStyles.inputError : ''} ${styles.selectPad}`.trim()}
          disabled={disabled}
          value={displayValue}
          onFocus={openDropdown}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            if (!isOpen) setIsOpen(true);
          }}
        />
        <div className={styles.selectCaret}>▼</div>
      </div>

      {isOpen && (
        <div id={listboxId} role="listbox" className={styles.selectDropdown}>
          {filtered.length === 0 ? (
            <div role="status" className={styles.selectEmpty}>No matching students found</div>
          ) : (
            filtered.map((s, idx) => {
              const isSelected = s.student_id === selectedStudentId;
              const isActive = idx === safeActiveIndex;
              const name = s.student_name || s.full_name || 'Unnamed';
              return (
                <div
                  key={s.student_id}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  data-active={isActive ? 'true' : undefined}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => { e.preventDefault(); handleSelect(s); }}
                  className={`${styles.selectOption} ${(isActive || isSelected) ? styles.selectOptionActive : ''}`.trim()}
                >
                  <span className={styles.optionName}>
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

import React from 'react';
import styles from './studentControls.module.css';

export interface SubjectDropdownMenuProps {
  availableSubjects: string[];
  selectedSubjects: string[];
  searchQuery: string;
  onToggle: (subject: string) => void;
  onAddNewSubject: (subject: string) => void;
}

export const SubjectDropdownMenu: React.FC<SubjectDropdownMenuProps> = ({
  availableSubjects,
  selectedSubjects,
  searchQuery,
  onToggle,
  onAddNewSubject,
}) => {
  const queryTrimmed = searchQuery.trim();
  const lowerQuery = queryTrimmed.toLowerCase();

  const filtered = availableSubjects.filter((subj) =>
    subj.toLowerCase().includes(lowerQuery)
  );

  const exactMatchExists = availableSubjects.some(
    (subj) => subj.toLowerCase() === lowerQuery
  );
  const showAddOption = queryTrimmed.length > 0 && !exactMatchExists;

  return (
    <div role="listbox" aria-multiselectable="true" className={styles.subjDropdown}>
      {showAddOption && (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onAddNewSubject(queryTrimmed)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onAddNewSubject(queryTrimmed);
            }
          }}
          className={styles.subjAddOpt}
        >
          <span>＋ Add &ldquo;{queryTrimmed}&rdquo;</span>
        </div>
      )}

      {filtered.map((subj) => {
        const isSelected = selectedSubjects.some(
          (s) => s.toLowerCase() === subj.toLowerCase()
        );
        return (
          <div
            key={subj}
            role="option"
            aria-selected={isSelected}
            tabIndex={0}
            onClick={() => onToggle(subj)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggle(subj);
              }
            }}
            className={`${styles.subjOption} ${isSelected ? styles.subjOptionActive : ''}`.trim()}
          >
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => {}}
              className={styles.subjCheckbox}
            />
            <span>{subj}</span>
          </div>
        );
      })}

      {filtered.length === 0 && !showAddOption && (
        <div className={styles.subjEmpty}>No matching subjects</div>
      )}
    </div>
  );
};

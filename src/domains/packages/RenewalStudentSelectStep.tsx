import React, { useState, useEffect } from 'react';
import { Student } from '../students/studentTypes';
import { fetchStudents } from '../students/studentApi';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

export interface RenewalStudentSelectStepProps {
  selectedStudent: Student | null;
  onSelectStudent: (student: Student) => void;
  token?: string | null;
}

export const RenewalStudentSelectStep: React.FC<RenewalStudentSelectStepProps> = ({
  selectedStudent, onSelectStudent, token,
}) => {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 250);
  const [candidates, setCandidates] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const runSearch = async () => {
      setLoading(true);
      try {
        const all = await fetchStudents(debounced ? { query: debounced } : undefined, token);
        if (active) {
          const q = debounced.trim().toLowerCase();
          const filtered = all.filter((s) => {
            if (!q) return true;
            const name = (s.student_name || s.full_name || '').toLowerCase();
            const sid = (s.student_id || '').toLowerCase();
            const phone = (s.parent_phone || s.phone || '').toLowerCase();
            return name.includes(q) || sid.includes(q) || phone.includes(q);
          });
          setCandidates(filtered.slice(0, 8));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    runSearch();
    return () => { active = false; };
  }, [debounced, token]);

  return (
    <div className={styles.stepWrap}>
      <label className={styles.stepHeading}>Step 1: Select Student to Renew</label>
      <input
        type="search"
        placeholder="Search by student name, student ID (e.g. STU_006), or parent phone…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className={formStyles.input}
      />
      {loading && <div className={styles.hintText}>Searching students…</div>}
      <div className={styles.candidateList}>
        {candidates.map((s) => {
          const isSelected = selectedStudent?.student_id === s.student_id;
          return (
            <div
              key={s.student_id}
              onClick={() => onSelectStudent(s)}
              className={`${styles.candidateCard} ${isSelected ? styles.candidateSelected : ''}`.trim()}
            >
              <div>
                <strong className={styles.candidateName}>{s.student_name || s.full_name}</strong>
                <span className={styles.candidateId}>{s.student_id}</span>
                <div className={styles.candidateMeta}>
                  Parent: {s.parent_name || '—'} · Phone: {s.parent_phone || s.phone || '—'} · Subject: {s.subject || 'General'}
                </div>
              </div>
              <span className={s.status === 'ACTIVE' ? styles.pillActive : styles.pillInactive}>
                {s.status || 'ACTIVE'}
              </span>
            </div>
          );
        })}
      </div>
      {selectedStudent && (
        <div className={styles.selectedBanner}>
          Selected student: <strong>{selectedStudent.student_name || selectedStudent.full_name}</strong> (<code>{selectedStudent.student_id}</code>). Permanent ID will be strictly preserved.
        </div>
      )}
    </div>
  );
};

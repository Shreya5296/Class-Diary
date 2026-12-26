import React, { useState, useEffect } from 'react';
import { Student } from '../students/studentTypes';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { fetchStudents } from '../students/studentApi';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useOptionalAppData } from '../../context/AppDataContext';
import formStyles from '../../components/forms/forms.module.css';
import styles from './renewalModal.module.css';

interface RenewalStudentSelectStepProps {
  selectedStudent: Student | null;
  onSelectStudent: (student: Student) => void;
  token?: string | null;
}

export function getRenewalDisabledReason(
  student: Student,
  hasPackagesData?: boolean,
  hasNonVoidPackage?: boolean
): string | null {
  const st = String(student.status || 'ACTIVE').trim().toUpperCase();
  if (st === 'HOLD' || st === 'PAUSED') return 'On hold';
  if (st === 'INACTIVE') return 'Inactive';
  if (st === 'ARCHIVED') return 'Archived';
  if (hasPackagesData && !hasNonVoidPackage) return 'No active package';
  return null;
}

export const RenewalStudentSelectStep: React.FC<RenewalStudentSelectStepProps> = ({
  selectedStudent, onSelectStudent, token,
}) => {
  const appData = useOptionalAppData();
  const cachedPackages = appData?.dashboardData?.packages;
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 250);
  const [candidates, setCandidates] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const filterList = (all: Student[]) => {
      const q = debounced.trim().toLowerCase();
      return all.filter((s) => {
        if (!q) return true;
        const name = (s.student_name || s.full_name || '').toLowerCase();
        const sid = (s.student_id || '').toLowerCase();
        const phone = (s.parent_phone || s.phone || '').toLowerCase();
        return name.includes(q) || sid.includes(q) || phone.includes(q);
      });
    };
    if (appData?.dashboardData) {
      setCandidates(filterList(appData.dashboardData.students || []));
      setLoading(false);
      return () => { active = false; };
    }
    const runSearch = async () => {
      setLoading(true);
      try {
        const all = await fetchStudents(debounced ? { query: debounced } : undefined, token);
        if (active) setCandidates(filterList(all));
      } finally {
        if (active) setLoading(false);
      }
    };
    runSearch();
    return () => { active = false; };
  }, [debounced, token, appData?.dashboardData]);

  const activePkgStudentIds = new Set(
    (cachedPackages || [])
      .filter((p) => {
        const st = String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase();
        return st !== 'VOID' && st !== 'CANCELLED';
      })
      .map((p) => p.student_id)
  );
  const hasPackagesLoaded = Array.isArray(cachedPackages) && cachedPackages.length > 0;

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
          const disabledReason = getRenewalDisabledReason(s, hasPackagesLoaded, activePkgStudentIds.has(s.student_id));
          const isDisabled = Boolean(disabledReason);
          return (
            <div
              key={s.student_id}
              onClick={isDisabled ? undefined : () => onSelectStudent(s)}
              aria-disabled={isDisabled || undefined}
              className={`${styles.candidateCard} ${isSelected ? styles.candidateSelected : ''} ${isDisabled ? styles.candidateDisabled : ''}`.trim()}
            >
              <div>
                <strong className={styles.candidateName}>{s.student_name || s.full_name}</strong>
                <span className={styles.candidateId}>{formatDisplayStudentId(s.student_id)}</span>
                <div className={styles.candidateMeta}>
                  Parent: {s.parent_name || '—'} · Phone: {s.parent_phone || s.phone || '—'} · Subject: {s.subject || 'General'}
                </div>
                {disabledReason && <div className={styles.candidateDisabledReason}>{disabledReason}</div>}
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
          Selected student: <strong>{selectedStudent.student_name || selectedStudent.full_name}</strong> (<code>{formatDisplayStudentId(selectedStudent.student_id)}</code>). Permanent ID will be strictly preserved.
        </div>
      )}
    </div>
  );
};

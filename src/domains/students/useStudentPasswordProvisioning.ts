import { useState } from 'react';
import { Student } from './studentTypes';
import { generateMissingPasswords, GeneratedPasswordItem } from './studentApi';

interface UsePasswordProvisioningOpts {
  token: string | null;
  hasSharedStore: boolean;
  updateDashboardCache?: (updater: (prev: any) => any) => void;
  setLocalStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  setLocalAllStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  onFeedback: (msg: string, skipRefetch?: boolean) => void;
}

export function useStudentPasswordProvisioning({
  token, hasSharedStore, updateDashboardCache, setLocalStudents, setLocalAllStudents, onFeedback,
}: UsePasswordProvisioningOpts) {
  const [generatedMissing, setGeneratedMissing] = useState<GeneratedPasswordItem[] | null>(null);
  const [genMissingBusy, setGenMissingBusy] = useState(false);

  const markPasswordsSet = (ids: string[]) => {
    const idSet = new Set(ids);
    const patch = (list: Student[]) => list.map((s) => (idSet.has(s.student_id) ? { ...s, has_password: true } : s));
    if (hasSharedStore && updateDashboardCache) {
      updateDashboardCache((prev: any) => (prev ? { ...prev, students: patch(prev.students || []) } : prev));
    } else {
      setLocalStudents(patch);
      setLocalAllStudents(patch);
    }
  };

  const handleGenerateMissing = async () => {
    setGenMissingBusy(true);
    try {
      const res = await generateMissingPasswords(token);
      if (res.generated?.length) {
        setGeneratedMissing(res.generated);
        markPasswordsSet(res.generated.map((g) => g.student_id));
      } else {
        onFeedback('All students already have passwords.', true);
      }
    } catch (err: unknown) {
      onFeedback((err as Error)?.message || 'Failed to generate missing passwords.', true);
    } finally {
      setGenMissingBusy(false);
    }
  };

  return {
    generatedMissing,
    clearGeneratedMissing: () => setGeneratedMissing(null),
    genMissingBusy,
    markPasswordsSet,
    handleGenerateMissing,
  };
}

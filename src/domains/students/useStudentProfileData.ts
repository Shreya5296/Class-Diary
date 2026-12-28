import { useState, useEffect, useCallback, useMemo } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { fetchStudentProfileCombined } from '../../api/studentProfileApi';
import { useOptionalAppData } from '../../context/AppDataContext';

interface StudentProfileSharedData {
  packages: Package[];
  payments: Payment[];
  classes: ClassSession[];
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Serves a student's packages, classes, and payments directly from the shared
 * app data store (zero backend calls on navigation). Falls back to
 * studentProfile.combined only when rendered outside AppDataProvider.
 */
export function useStudentProfileData(studentId: string, token?: string | null): StudentProfileSharedData {
  const appData = useOptionalAppData();
  const hasSharedStore = Boolean(appData);
  const dash = appData?.dashboardData;

  const [localPackages, setLocalPackages] = useState<Package[]>([]);
  const [localPayments, setLocalPayments] = useState<Payment[]>([]);
  const [localClasses, setLocalClasses] = useState<ClassSession[]>([]);
  const [localLoading, setLocalLoading] = useState(() => !hasSharedStore);

  const reload = useCallback(async () => {
    if (hasSharedStore) {
      if (appData?.refreshAppData) await appData.refreshAppData(token);
      else await appData?.getDashboard(token, true);
      return;
    }
    setLocalLoading(true);
    try {
      const data = await fetchStudentProfileCombined(studentId, token).catch(() => ({ packages: [], payments: [], classes: [] }));
      setLocalPackages(data.packages);
      setLocalPayments(data.payments);
      setLocalClasses(data.classes);
    } finally {
      setLocalLoading(false);
    }
  }, [hasSharedStore, appData, studentId, token]);

  useEffect(() => {
    if (hasSharedStore) return;
    let active = true;
    setLocalLoading(true);
    fetchStudentProfileCombined(studentId, token)
      .catch(() => ({ packages: [], payments: [], classes: [] }))
      .then((data) => {
        if (!active) return;
        setLocalPackages(data.packages);
        setLocalPayments(data.payments);
        setLocalClasses(data.classes);
        setLocalLoading(false);
      });
    return () => { active = false; };
  }, [hasSharedStore, studentId, token]);

  const sharedPackages = useMemo(() => {
    if (!dash) return [];
    return (dash.packages || [])
      .filter((p) => p && p.student_id === studentId)
      .slice()
      .sort((a, b) => {
        const d = String(b.start_date || '').localeCompare(String(a.start_date || ''));
        return d !== 0 ? d : Number((b as any)._rowIndex || 0) - Number((a as any)._rowIndex || 0);
      });
  }, [dash?.packages, studentId]);

  const sharedPayments = useMemo(() => {
    const source = appData?.financesData?.payments || dash?.payments || [];
    return source.filter((p) => p && p.student_id === studentId);
  }, [appData?.financesData?.payments, dash?.payments, studentId]);

  const sharedClasses = useMemo(() => {
    if (!dash) return [];
    return (dash.classes || []).filter((c) => c && c.student_id === studentId);
  }, [dash?.classes, studentId]);

  if (hasSharedStore) {
    return {
      packages: sharedPackages,
      payments: sharedPayments,
      classes: sharedClasses,
      loading: !dash && !appData?.dashboardError,
      reload,
    };
  }

  return { packages: localPackages, payments: localPayments, classes: localClasses, loading: localLoading, reload };
}

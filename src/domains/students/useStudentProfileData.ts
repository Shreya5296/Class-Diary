import { useState, useEffect, useCallback } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { fetchStudentProfileCombined } from '../../api/studentProfileApi';

export interface StudentProfileSharedData {
  packages: Package[];
  payments: Payment[];
  classes: ClassSession[];
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Fetches packages, classes, and payments in ONE studentProfile.combined call
 * and shares the result across StudentFinancialSummaryCard, PackageList,
 * PaymentList, and ClassSchedule on the student profile page.
 */
export function useStudentProfileData(studentId: string, token?: string | null): StudentProfileSharedData {
  const [packages, setPackages] = useState<Package[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [classes, setClasses] = useState<ClassSession[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchStudentProfileCombined(studentId, token).catch(() => ({ packages: [], payments: [], classes: [] }));
      setPackages(data.packages);
      setPayments(data.payments);
      setClasses(data.classes);
    } finally {
      setLoading(false);
    }
  }, [studentId, token]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStudentProfileCombined(studentId, token)
      .catch(() => ({ packages: [], payments: [], classes: [] }))
      .then((data) => {
        if (!active) return;
        setPackages(data.packages);
        setPayments(data.payments);
        setClasses(data.classes);
        setLoading(false);
      });
    return () => { active = false; };
  }, [studentId, token]);

  return { packages, payments, classes, loading, reload };
}

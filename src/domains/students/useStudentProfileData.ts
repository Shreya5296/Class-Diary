import { useState, useEffect, useCallback } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { fetchPackages } from '../packages/packageApi';
import { fetchPayments } from '../payments/paymentApi';
import { fetchClasses } from '../classes/classApi';

export interface StudentProfileSharedData {
  packages: Package[];
  payments: Payment[];
  classes: ClassSession[];
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Fetches packages, payments, and classes ONCE for a student profile and shares
 * the result across StudentFinancialSummaryCard and PackageList.
 */
export function useStudentProfileData(studentId: string, token?: string | null): StudentProfileSharedData {
  const [packages, setPackages] = useState<Package[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [classes, setClasses] = useState<ClassSession[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgs, pays, cls] = await Promise.all([
        fetchPackages(studentId, token).catch(() => []),
        fetchPayments(studentId, undefined, token).catch(() => []),
        fetchClasses(studentId, token).catch(() => []),
      ]);
      setPackages(pkgs);
      setPayments(pays);
      setClasses(cls);
    } finally {
      setLoading(false);
    }
  }, [studentId, token]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchPackages(studentId, token).catch(() => []),
      fetchPayments(studentId, undefined, token).catch(() => []),
      fetchClasses(studentId, token).catch(() => []),
    ]).then(([pkgs, pays, cls]) => {
      if (!active) return;
      setPackages(pkgs);
      setPayments(pays);
      setClasses(cls);
      setLoading(false);
    });
    return () => { active = false; };
  }, [studentId, token]);

  return { packages, payments, classes, loading, reload };
}

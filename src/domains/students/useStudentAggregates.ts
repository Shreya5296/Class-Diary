import { useState, useEffect, useCallback, useMemo } from 'react';
import { Package } from '../packages/packageTypes';
import { fetchPackages } from '../packages/packageApi';
import { Payment } from '../payments/paymentTypes';
import { fetchPayments } from '../payments/paymentApi';
import { fetchClasses } from '../classes/classApi';
import { ClassSession } from '../classes/classTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { parseCanonicalScheduleString } from './scheduleFormatter';
import { getLatestCompletedClassDate } from './studentStatusClassifier';
import { calculateStudentFinancialBalances, CurrencyFinancialBalance } from '../finances/studentFinancialAccounting';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { useOptionalAppData } from '../../context/AppDataContext';

export interface StudentFinancialInfo {
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
  availableCredit?: number;
  currency: string;
  inInr?: number;
  currencyBalances?: CurrencyFinancialBalance[];
}

interface LocalAggregates {
  packages: Package[];
  payments: Payment[];
  classes: ClassSession[];
}

/** Decides what the Students page can take from the shared cache and
 *  whether it must fetch its own data. Shared cache present -> no fetch. */
export function resolveSharedAggregates(ctx: { dashboardData?: any; financesData?: any } | null): {
  needsFetch: boolean; packages: Package[]; payments: Payment[]; classes: ClassSession[];
} {
  const dash = ctx?.dashboardData;
  if (!dash) return { needsFetch: true, packages: [], payments: [], classes: [] };
  const fin = ctx?.financesData;
  return {
    needsFetch: false,
    packages: dash.packages || [],
    payments: fin?.payments || dash.payments || [],
    classes: dash.classes || [],
  };
}

export function useStudentAggregates(studentIds: string[], token?: string | null) {
  const ctx = useOptionalAppData();
  const shared = useMemo(() => resolveSharedAggregates(ctx), [ctx?.dashboardData, ctx?.financesData]);

  const [local, setLocal] = useState<LocalAggregates | null>(null);

  // Fetch only when the shared cache has nothing (direct page open, or a
  // write just invalidated it). With shared data present, no extra
  // packages/payments/classes calls are made.
  const loadAggregates = useCallback(async () => {
    const [pkgs, pays, cls] = await Promise.all([
      fetchPackages(undefined, token).catch(() => []),
      fetchPayments(undefined, undefined, token).catch(() => []),
      fetchClasses(undefined, token).catch(() => []),
    ]);
    setLocal({ packages: pkgs, payments: pays, classes: cls });
  }, [token]);

  useEffect(() => {
    if (shared.needsFetch) loadAggregates();
  }, [shared.needsFetch, loadAggregates]);

  const packages = useMemo<Package[]>(() => shared.needsFetch ? (local?.packages ?? []) : shared.packages, [shared, local]);
  const payments = useMemo<Payment[]>(
    () => shared.needsFetch ? (local?.payments ?? []) : shared.payments,
    [shared, local]
  );
  const classes = useMemo<ClassSession[]>(() => shared.needsFetch ? (local?.classes ?? []) : shared.classes, [shared, local]);
  const loading = shared.needsFetch && !local;

  const schedulesMap = useMemo<Record<string, WeeklyScheduleEntry[]>>(() => {
    const sids = studentIds.length > 0 ? studentIds : Array.from(new Set(packages.map((p) => p.student_id)));
    const map: Record<string, WeeklyScheduleEntry[]> = {};
    for (const sid of sids) {
      const studentPkgs = packages
        .filter((p) => p.student_id === sid)
        .sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
      const activePkg =
        studentPkgs.find((p) => p.status === 'ACTIVE' && Boolean(p.class_schedule)) ||
        studentPkgs.find((p) => Boolean(p.class_schedule)) ||
        studentPkgs[0];
      map[sid] = activePkg?.class_schedule
        ? parseCanonicalScheduleString(activePkg.class_schedule, Number(activePkg.class_duration) || 60)
        : [];
    }
    return map;
  }, [packages, studentIds]);

  const getStudentBalance = useCallback((sid: string) => {
    const bal = getStudentClassBalance(packages, classes, sid);
    return { totalPurchased: bal.totalPurchased, totalConsumed: bal.totalConsumed, packages: packages.filter((p) => p.student_id === sid) };
  }, [packages, classes]);

  const getStudentLastCompletedDate = useCallback(
    (sid: string): string | null => getLatestCompletedClassDate(classes, sid),
    [classes]);

  const getStudentSchedule = useCallback((sid: string): WeeklyScheduleEntry[] => schedulesMap[sid] || [], [schedulesMap]);
  const getStudentMeetingLink = useCallback((_sid: string): any => undefined, []);

  const getStudentFinancials = useCallback((sid: string): StudentFinancialInfo => {
    const currencyBalances = calculateStudentFinancialBalances(packages, payments, sid);
    const primary = currencyBalances[0] || { currency: 'INR', totalPayable: 0, totalPaid: 0, outstanding: 0, availableCredit: 0 };
    let totalInInr = 0;
    const studentPays = payments.filter((p) => p.student_id === sid && p.status !== 'VOIDED' && p.payment_status !== 'VOIDED');
    for (const pay of studentPays) {
      if (pay.in_inr) totalInInr += Number(pay.in_inr);
    }
    return {
      totalInvoiced: primary.totalPayable, totalPaid: primary.totalPaid, outstanding: primary.outstanding,
      availableCredit: primary.availableCredit, currency: primary.currency, inInr: totalInInr > 0 ? totalInInr : undefined,
      currencyBalances,
    };
  }, [packages, payments]);

  return {
    packages, payments, classes, loading,
    refetch: loadAggregates, getStudentBalance, getStudentLastCompletedDate,
    getStudentSchedule, getStudentMeetingLink, getStudentFinancials,
  };
}

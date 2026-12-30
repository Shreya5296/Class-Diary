import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
import { hasStudentOverdueDueDate } from '../finances/studentBalanceCalculator';
import { getStudentClassBalance } from '../packages/studentClassBalance';
import { getCreditBookingSummary, CreditBookingSummary } from '../packages/creditBookingSummary';
import { useOptionalAppData } from '../../context/AppDataContext';

export interface StudentFinancialInfo {
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
  availableCredit?: number;
  currency: string;
  inInr?: number;
  hasOverdueDueDate?: boolean;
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
  const inFlightRef = useRef<Promise<void> | null>(null);
  const lastSharedRef = useRef<LocalAggregates | null>(null);
  if (!shared.needsFetch) {
    lastSharedRef.current = { packages: shared.packages, payments: shared.payments, classes: shared.classes };
  }

  const loadAggregates = useCallback(async () => {
    if (ctx) { await (ctx.refreshAppData ? ctx.refreshAppData(token) : ctx.getDashboard(token, true)); return; }
    if (inFlightRef.current) return inFlightRef.current;
    const run = (async () => {
      try {
        const [pkgs, pays, cls] = await Promise.all([
          fetchPackages(undefined, token).catch(() => []), fetchPayments(undefined, undefined, token).catch(() => []), fetchClasses(undefined, token).catch(() => []),
        ]);
        setLocal({ packages: pkgs, payments: pays, classes: cls });
      } finally { inFlightRef.current = null; }
    })();
    inFlightRef.current = run;
    return run;
  }, [ctx, token]);

  useEffect(() => {
    if (!ctx && shared.needsFetch) loadAggregates();
  }, [ctx, shared.needsFetch, loadAggregates]);

  const fallback = local ?? lastSharedRef.current;
  const packages = useMemo<Package[]>(() => shared.needsFetch ? (fallback?.packages ?? []) : shared.packages, [shared, fallback]);
  const payments = useMemo<Payment[]>(
    () => shared.needsFetch ? (fallback?.payments ?? []) : shared.payments,
    [shared, fallback]
  );
  const classes = useMemo<ClassSession[]>(() => shared.needsFetch ? (fallback?.classes ?? []) : shared.classes, [shared, fallback]);
  const loading = shared.needsFetch && !fallback;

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

  const getStudentBookingSummary = useCallback((sid: string): CreditBookingSummary | undefined => {
    const stuList = ctx?.dashboardData?.students || [];
    const pending = stuList.find((s: any) => s.student_id === sid)?.pending_makeups_count || 0;
    if (classes.length === 0 && pending <= 0) return undefined;
    const bal = getStudentClassBalance(packages, classes, sid);
    return getCreditBookingSummary(classes, sid, bal.remaining, Date.now(), pending);
  }, [packages, classes, ctx?.dashboardData?.students]);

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
      hasOverdueDueDate: hasStudentOverdueDueDate(packages, sid),
      currencyBalances,
    };
  }, [packages, payments]);

  return {
    packages, payments, classes, loading,
    refetch: loadAggregates, getStudentBalance, getStudentBookingSummary, getStudentLastCompletedDate,
    getStudentSchedule, getStudentMeetingLink, getStudentFinancials,
  };
}

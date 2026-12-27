import { useState, useEffect } from 'react';
import { Student } from '../students/studentTypes';
import { Package } from './packageTypes';
import { RenewalFormData, RenewalStudentSummary } from './packageRenewalTypes';
import { getStudentClassBalance } from './studentClassBalance';
import { getPackagePerClassRate } from './packagePlanCalculations';
import { fetchPackages } from './packageApi';
import { fetchClasses } from '../classes/classApi';
import { fetchPayments } from '../payments/paymentApi';
import { parseCanonicalScheduleString } from '../students/scheduleFormatter';
import { useOptionalAppData } from '../../context/AppDataContext';
import { applyRenewalDerivedFields, computeTotalFromRate } from './renewalCalculations';

export function resolveLatestActivePackage(packages: Package[]): Package | null {
  const activePkgs = packages.filter((p) => {
    const st = String(p.status || (p as any).package_status || '').trim().toUpperCase();
    return st !== 'VOID' && st !== 'CANCELLED';
  });
  if (activePkgs.length === 0) return null;

  const activeStatusPkgs = activePkgs.filter((p) => String(p.status).trim().toUpperCase() === 'ACTIVE');
  const pool = activeStatusPkgs.length > 0 ? activeStatusPkgs : activePkgs;

  return pool.slice().sort((a, b) => {
    const dateA = a.start_date || '';
    const dateB = b.start_date || '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return String(b.package_id || '').localeCompare(String(a.package_id || ''));
  })[0];
}

export function resolveRenewalPlanType(pkg?: Package | null, fallback = 'Per Class'): string {
  if (!pkg?.plan_type && !pkg?.package_name) return fallback;
  const raw = String(pkg.plan_type || pkg.package_name || '').trim();
  const upper = raw.toUpperCase();
  if (upper.includes('PACKAGE') || upper.includes('BLOCK')) return 'Package';
  if (upper.includes('PER CLASS') || upper.includes('PER_CLASS')) return 'Per Class';
  if (upper.includes('HOURLY')) return 'Hourly';
  if (upper.includes('YEARLY') || upper.includes('ANNUAL')) return 'Yearly';
  return raw;
}

function getTodayKolkataDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function useStudentRenewalForm(initialStudent: Student | null | undefined, token?: string | null, freezeRef?: { current: boolean }) {
  const appData = useOptionalAppData();
  const [student, setStudent] = useState<Student | null>(initialStudent || null);
  const [step, setStep] = useState<number>(initialStudent ? 2 : 1);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summary, setSummary] = useState<RenewalStudentSummary | null>(null);

  const [formData, setFormData] = useState<RenewalFormData>({
    student: initialStudent || null,
    new_classes_purchased: '12',
    plan_type: 'Per Class',
    currency: 'INR',
    per_class: '',
    package_price: '',
    class_duration: '60',
    start_date: getTodayKolkataDate(),
    end_date: '',
    next_due_date: '',
    schedules: [],
    payment: {
      record_payment: true,
      amount: '',
      currency: 'INR',
      in_inr: '',
      payment_date: getTodayKolkataDate(),
    },
    confirmed: false,
  });

  useEffect(() => {
    if (!student || freezeRef?.current) return;
    let active = true;
    const apply = (pkgs: Package[], cls: any[], pays: any[]) => {
      if (!active || freezeRef?.current) return;
      const exPkg = resolveLatestActivePackage(pkgs);
      const balance = getStudentClassBalance(pkgs, cls, student.student_id);
      const purchased = balance.totalPurchased;
      const consumed = balance.totalConsumed;
      const cur = exPkg?.currency || 'INR';
      const dur = String(exPkg?.class_duration || '60');
      const scheds = exPkg?.class_schedule ? parseCanonicalScheduleString(exPkg.class_schedule, Number(dur) || 60) : [];
      const exactRate = exPkg ? (getPackagePerClassRate(exPkg, undefined, cls.length > 0 ? cls : undefined) || Number(exPkg.per_class || 0)) : 0;
      const rate = exactRate > 0 ? String(exactRate) : '';
      const planType = resolveRenewalPlanType(exPkg, 'Per Class');
      setSummary({ student, package: exPkg, cumulativePurchased: purchased, cumulativeConsumed: consumed, availableBalance: balance.remaining, payments: pays, schedules: scheds, sessions: cls });
      setFormData((prev) => {
        const nextScheds = scheds.length > 0 ? scheds : prev.schedules;
        const nextCount = prev.new_classes_purchased || '12';
        const nextPrice = rate ? computeTotalFromRate(nextCount, rate) : '';
        const rawEnd = exPkg?.end_date || exPkg?.expiry_date || '';
        const defaultStart = /^\d{4}-\d{2}-\d{2}/.test(String(rawEnd).trim()) ? String(rawEnd).trim().slice(0, 10) : '';
        const base: RenewalFormData = {
          ...prev, student, currency: cur, class_duration: dur, per_class: rate,
          package_price: nextPrice, plan_type: planType, schedules: nextScheds,
          start_date: defaultStart || prev.start_date,
          end_date: '', next_due_date: '',
          payment: { ...prev.payment, currency: cur },
        };
        return applyRenewalDerivedFields(base, { sessions: cls, studentId: student.student_id, oldScheduleStr: exPkg?.class_schedule });
      });
      setLoadingSummary(false);
    };
    const dash = appData?.dashboardData;
    if (dash) {
      apply(
        (dash.packages || []).filter((p) => p.student_id === student.student_id),
        (dash.classes || []).filter((c) => c.student_id === student.student_id),
        (dash.payments || []).filter((p) => p.student_id === student.student_id)
      );
      return () => { active = false; };
    }
    setLoadingSummary(true);
    Promise.all([
      fetchPackages(student.student_id, token).catch(() => []),
      fetchClasses(student.student_id, token).catch(() => []),
      fetchPayments(student.student_id, undefined, token).catch(() => []),
    ]).then(([pkgs, cls, pays]) => apply(pkgs, cls, pays));
    return () => { active = false; };
  }, [student?.student_id, token, appData?.dashboardData]);

  const selectStudent = (s: Student) => {
    setStudent(s);
    setFormData((prev) => ({ ...prev, student: s }));
    setStep(2);
  };

  return {
    student, selectStudent, step, setStep, loadingSummary,
    summary, formData, setFormData,
  };
}

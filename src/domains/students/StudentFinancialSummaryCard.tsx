import React, { useState, useEffect, useMemo } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { ClassSession } from '../classes/classTypes';
import { fetchPackages } from '../packages/packageApi';
import { fetchPayments } from '../payments/paymentApi';
import { fetchClasses } from '../classes/classApi';
import { calculateStudentFinancialBalances, CurrencyFinancialBalance } from '../finances/studentFinancialAccounting';
import { calculateStudentPerClassRate, StudentPerClassRateResult } from '../finances/packageRateCalculator';
import { StudentFinancialCardView } from './StudentFinancialCardView';

interface StudentFinancialSummaryCardProps {
  studentId: string;
  token?: string | null;
  refreshKey?: number;
  sharedData?: {
    packages: Package[];
    payments: Payment[];
    classes: ClassSession[];
    loading: boolean;
  };
}

export const StudentFinancialSummaryCard: React.FC<StudentFinancialSummaryCardProps> = ({
  studentId, token, refreshKey, sharedData,
}) => {
  const [loading, setLoading] = useState(true);
  const [balances, setBalances] = useState<CurrencyFinancialBalance[]>([]);
  const [inInrByCurrency, setInInrByCurrency] = useState<Record<string, number>>({});
  const [rateResult, setRateResult] = useState<StudentPerClassRateResult | null>(null);

  useEffect(() => {
    if (sharedData) return;
    let active = true;
    setLoading(true);
    Promise.all([
      fetchPackages(studentId, token).catch(() => []),
      fetchPayments(studentId, undefined, token).catch(() => []),
      fetchClasses(studentId, token).catch(() => []),
    ]).then(([pkgs, pays, cls]) => {
      if (!active) return;
      setBalances(calculateStudentFinancialBalances(pkgs, pays, studentId));
      setInInrByCurrency(sumInInrByCurrency(pays, studentId));
      setRateResult(calculateStudentPerClassRate(studentId, pkgs, pays, cls));
      setLoading(false);
    });
    return () => { active = false; };
  }, [studentId, token, refreshKey, Boolean(sharedData)]);

  const sharedBalances = useMemo(
    () => (sharedData ? calculateStudentFinancialBalances(sharedData.packages, sharedData.payments, studentId) : null),
    [sharedData?.packages, sharedData?.payments, studentId]
  );
  const sharedRate = useMemo(
    () => (sharedData ? calculateStudentPerClassRate(studentId, sharedData.packages, sharedData.payments, sharedData.classes) : null),
    [sharedData?.packages, sharedData?.payments, sharedData?.classes, studentId]
  );

  const sharedInInr = useMemo(
    () => (sharedData ? sumInInrByCurrency(sharedData.payments, studentId) : {}),
    [sharedData?.payments, studentId]
  );

  if (sharedData) {
    return <StudentFinancialCardView balances={sharedBalances || []} inInrByCurrency={sharedInInr} rateResult={sharedRate} loading={sharedData.loading} />;
  }
  return <StudentFinancialCardView balances={balances} inInrByCurrency={inInrByCurrency} rateResult={rateResult} loading={loading} />;
};

function sumInInrByCurrency(payments: Payment[], studentId: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const p of payments) {
    if (p.student_id !== studentId) continue;
    const st = String(p.status || p.payment_status || '').toUpperCase();
    if (st === 'VOID' || st === 'VOIDED' || st === 'CANCELLED') continue;
    const cur = String(p.currency || 'INR').trim().toUpperCase();
    const inr = Number(p.in_inr) || 0;
    if (cur !== 'INR' && inr > 0) map[cur] = (map[cur] || 0) + inr;
  }
  return map;
}

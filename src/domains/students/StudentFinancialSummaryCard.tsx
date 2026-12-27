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
import { useOptionalAppData } from '../../context/AppDataContext';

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
  const appData = useOptionalAppData();
  const [loading, setLoading] = useState(true);
  const [balances, setBalances] = useState<CurrencyFinancialBalance[]>([]);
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
      setRateResult(calculateStudentPerClassRate(studentId, pkgs, pays, cls));
      setLoading(false);
    });
    return () => { active = false; };
  }, [studentId, token, refreshKey, Boolean(sharedData)]);

  const sharedBalances = useMemo(
    () => (sharedData ? calculateStudentFinancialBalances(sharedData.packages, sharedData.payments, studentId, appData?.dashboardData?.outstandingByStudent) : null),
    [sharedData?.packages, sharedData?.payments, studentId, appData?.dashboardData?.outstandingByStudent]
  );
  const sharedRate = useMemo(
    () => (sharedData ? calculateStudentPerClassRate(studentId, sharedData.packages, sharedData.payments, sharedData.classes) : null),
    [sharedData?.packages, sharedData?.payments, sharedData?.classes, studentId]
  );

  if (sharedData) {
    return <StudentFinancialCardView balances={sharedBalances || []} rateResult={sharedRate} loading={sharedData.loading} />;
  }
  return <StudentFinancialCardView balances={balances} rateResult={rateResult} loading={loading} />;
};

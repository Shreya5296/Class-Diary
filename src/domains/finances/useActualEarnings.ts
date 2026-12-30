import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSavedTimezone } from '../../lib/userPreferences';
import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { calculateActualMonthlyEarnings, getAvailableEarningsMonthRange, getMonthBounds, stepMonthString } from './actualEarnings';

interface UseActualEarningsOptions {
  token?: string | null;
  classes?: ClassSession[];
  packages?: Package[];
  payments?: Payment[];
  timeZone?: string;
}

export function useActualEarnings({
  token,
  classes: propClasses,
  packages: propPackages,
  payments: propPayments,
  timeZone,
}: UseActualEarningsOptions) {
  let ctx: ReturnType<typeof useAppData> | null = null;
  try {
    ctx = useAppData();
  } catch {
    ctx = null;
  }

  const activeTz = timeZone || getSavedTimezone() || 'Asia/Kolkata';
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    toInputDateFormat(new Date(), activeTz).slice(0, 7)
  );
  const [loadingMonth, setLoadingMonth] = useState(false);

  const { startDate, endDate } = useMemo(() => getMonthBounds(selectedMonth), [selectedMonth]);
  const ensureExternalRange = ctx?.ensureExternalRange;

  useEffect(() => {
    if (!ensureExternalRange || !startDate || !endDate) return;
    let cancelled = false;
    setLoadingMonth(true);
    ensureExternalRange(startDate, endDate, token)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMonth(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ensureExternalRange, startDate, endDate, token]);

  const classes = ctx?.dashboardData?.classes ?? propClasses ?? [];
  const packages = propPackages ?? ctx?.financesData?.packages ?? ctx?.dashboardData?.packages ?? [];
  const payments = propPayments ?? ctx?.financesData?.payments ?? ctx?.dashboardData?.payments ?? [];

  const monthRange = useMemo(() => getAvailableEarningsMonthRange(classes), [classes]);

  useEffect(() => {
    if (!monthRange) return;
    setSelectedMonth((prev) => {
      if (prev < monthRange.minMonth) return monthRange.minMonth;
      if (prev > monthRange.maxMonth) return monthRange.maxMonth;
      return prev;
    });
  }, [monthRange]);

  const result = useMemo(
    () => calculateActualMonthlyEarnings(classes, packages, payments, selectedMonth),
    [classes, packages, payments, selectedMonth]
  );

  const canStepPrev = Boolean(monthRange && selectedMonth > monthRange.minMonth);
  const canStepNext = Boolean(monthRange && selectedMonth < monthRange.maxMonth);

  const stepMonth = useCallback((delta: number) => {
    if (!monthRange) return;
    setSelectedMonth((prev) => {
      const next = stepMonthString(prev, delta);
      if (next < monthRange.minMonth || next > monthRange.maxMonth) return prev;
      return next;
    });
  }, [monthRange]);

  return {
    selectedMonth,
    startDate,
    endDate,
    loading: loadingMonth,
    canStepPrev,
    canStepNext,
    stepMonth,
    ...result,
  };
}

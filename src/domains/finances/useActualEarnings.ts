import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { useNowTick } from '../../hooks/useNowTick';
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
  const nowMs = useNowTick(true, 60000);
  const currentMonth = useMemo(() => toInputDateFormat(new Date(nowMs), activeTz).slice(0, 7), [nowMs, activeTz]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonth);
  const hasSteppedRef = useRef(false);
  const prevCurrentMonthRef = useRef(currentMonth);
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

  useEffect(() => {
    if (prevCurrentMonthRef.current !== currentMonth) {
      prevCurrentMonthRef.current = currentMonth;
      if (!hasSteppedRef.current) {
        setSelectedMonth(currentMonth);
      }
    }
  }, [currentMonth]);

  const classes = ctx?.dashboardData?.classes ?? propClasses ?? [];
  const packages = propPackages ?? ctx?.financesData?.packages ?? ctx?.dashboardData?.packages ?? [];
  const payments = propPayments ?? ctx?.financesData?.payments ?? ctx?.dashboardData?.payments ?? [];

  const monthRange = useMemo(
    () => getAvailableEarningsMonthRange(classes, currentMonth),
    [classes, currentMonth]
  );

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
    hasSteppedRef.current = true;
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

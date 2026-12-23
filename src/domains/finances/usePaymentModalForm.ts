import { useState, useEffect, useRef, useCallback } from 'react';
import { Package } from '../packages/packageTypes';
import { PaymentFormValues, resolveStudentPackageCurrency } from './paymentFormValidation';
import {
  getPendingPayment,
  getPendingPaymentForStudent,
  subscribePendingPayments,
  PendingPayment,
} from './paymentIdempotency';
import {
  IdempotencyEntry,
  buildPaymentPayloadSignature,
  createDefaultPaymentFormValues,
  createIdempotencyEntry,
  pendingToFormValues,
  resolveIdempotencyEntry,
} from './paymentIdempotencyState';

export function usePaymentModalForm(isOpen: boolean, packages: Package[], adminId?: string) {
  const [values, setValuesState] = useState<PaymentFormValues>(() => createDefaultPaymentFormValues());
  const [idempEntry, setIdempEntry] = useState<IdempotencyEntry>(() => createIdempotencyEntry(values));
  const [currentPending, setCurrentPendingState] = useState<PendingPayment | null>(null);

  const valuesRef = useRef<PaymentFormValues>(values);
  const pendingRef = useRef<PendingPayment | null>(currentPending);
  valuesRef.current = values;
  pendingRef.current = currentPending;

  const setCurrentPending = useCallback((next: PendingPayment | null) => {
    pendingRef.current = next;
    setCurrentPendingState(next);
  }, []);

  const hydratePending = useCallback((pending: PendingPayment) => {
    const nextValues = pendingToFormValues(pending);
    valuesRef.current = nextValues;
    pendingRef.current = pending;
    setValuesState(nextValues);
    setIdempEntry({
      key: pending.idempotency_key,
      signature: buildPaymentPayloadSignature(nextValues),
    });
    setCurrentPendingState(pending);
  }, []);

  const resetToFreshDefaults = useCallback(() => {
    const defaults = createDefaultPaymentFormValues();
    valuesRef.current = defaults;
    pendingRef.current = null;
    setValuesState(defaults);
    setCurrentPendingState(null);
    setIdempEntry(createIdempotencyEntry(defaults));
  }, []);

  const setValues = useCallback((updater: PaymentFormValues | ((prev: PaymentFormValues) => PaymentFormValues)) => {
    const next = typeof updater === 'function' ? updater(valuesRef.current) : updater;
    valuesRef.current = next;
    setValuesState(next);
    if (!pendingRef.current) {
      setIdempEntry((prev) => resolveIdempotencyEntry(prev, next, false));
    }
  }, []);

  const rotateIdempotencyKey = useCallback(() => {
    setIdempEntry(createIdempotencyEntry(valuesRef.current));
  }, []);

  const syncFromStorage = useCallback((resetIfEmpty: boolean) => {
    if (resetIfEmpty) {
      const anyPending = getPendingPayment(adminId);
      if (anyPending) hydratePending(anyPending);
      else resetToFreshDefaults();
      return;
    }

    const activeStudentId = valuesRef.current.student_id;
    if (activeStudentId) {
      const pendingForStudent = getPendingPaymentForStudent(activeStudentId, adminId);
      if (pendingForStudent) {
        hydratePending(pendingForStudent);
        return;
      }
    }

    const anyPending = getPendingPayment(adminId);
    if (anyPending && !activeStudentId) {
      hydratePending(anyPending);
    } else if (!anyPending && pendingRef.current) {
      pendingRef.current = null;
      setCurrentPendingState(null);
      setIdempEntry(createIdempotencyEntry(valuesRef.current));
    }
  }, [adminId, hydratePending, resetToFreshDefaults]);

  useEffect(() => {
    if (!isOpen) return;
    syncFromStorage(true);
    return subscribePendingPayments(() => syncFromStorage(false));
  }, [isOpen, syncFromStorage]);

  const handleStudentChange = useCallback((stuId: string) => {
    const studentPending = getPendingPaymentForStudent(stuId, adminId);
    if (studentPending) {
      hydratePending(studentPending);
      return;
    }
    const cur = resolveStudentPackageCurrency(stuId, packages);
    const nextValues: PaymentFormValues = {
      ...valuesRef.current,
      student_id: stuId,
      currency: cur,
      in_inr: cur === 'INR' ? '' : valuesRef.current.in_inr,
    };
    const hadPending = Boolean(pendingRef.current);
    valuesRef.current = nextValues;
    setValuesState(nextValues);
    if (hadPending) {
      pendingRef.current = null;
      setCurrentPendingState(null);
      setIdempEntry(createIdempotencyEntry(nextValues));
    } else {
      setIdempEntry((prev) => resolveIdempotencyEntry(prev, nextValues, false));
    }
  }, [adminId, hydratePending, packages]);

  return {
    values,
    setValues,
    idempKey: idempEntry.key,
    idempEntry,
    currentPending,
    setCurrentPending,
    handleStudentChange,
    handleDismissPending: resetToFreshDefaults,
    handlePaymentSaved: resetToFreshDefaults,
    rotateIdempotencyKey,
  };
}

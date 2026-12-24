import { useState, useEffect, useRef, useCallback } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { PaymentFormValues, resolveStudentPackageCurrency } from './paymentFormValidation';
import { getPendingPayment, getPendingPaymentForStudent, subscribePendingPayments, PendingPayment } from './paymentIdempotency';
import {
  IdempotencyEntry, buildPaymentPayloadSignature, createDefaultPaymentFormValues,
  createIdempotencyEntry, pendingToFormValues, resolveIdempotencyEntry,
  resolveStoredExchangeRate, deriveInrFromForeignAmount,
} from './paymentIdempotencyState';

export function usePaymentModalForm(isOpen: boolean, packages: Package[], adminId?: string, payments: Payment[] = []) {
  const [values, setValuesState] = useState<PaymentFormValues>(() => createDefaultPaymentFormValues());
  const [idempEntry, setIdempEntry] = useState<IdempotencyEntry>(() => createIdempotencyEntry(values));
  const [currentPending, setCurrentPendingState] = useState<PendingPayment | null>(null);

  const valuesRef = useRef<PaymentFormValues>(values);
  const pendingRef = useRef<PendingPayment | null>(currentPending);
  const manualInInrRef = useRef(false);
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
    manualInInrRef.current = Boolean(nextValues.in_inr);
    setValuesState(nextValues);
    setIdempEntry({ key: pending.idempotency_key, signature: buildPaymentPayloadSignature(nextValues) });
    setCurrentPendingState(pending);
  }, []);

  const resetToFreshDefaults = useCallback(() => {
    const defaults = createDefaultPaymentFormValues();
    valuesRef.current = defaults;
    pendingRef.current = null;
    manualInInrRef.current = false;
    setValuesState(defaults);
    setCurrentPendingState(null);
    setIdempEntry(createIdempotencyEntry(defaults));
  }, []);

  const setValues = useCallback((updater: PaymentFormValues | ((prev: PaymentFormValues) => PaymentFormValues)) => {
    const prev = valuesRef.current;
    let next = typeof updater === 'function' ? updater(prev) : updater;
    const curChanged = next.currency !== prev.currency;
    const amtChanged = next.amount !== prev.amount;
    const inrChanged = next.in_inr !== prev.in_inr;
    if (curChanged) manualInInrRef.current = false;
    else if (inrChanged && !amtChanged) manualInInrRef.current = true;
    const curUpper = String(next.currency || 'INR').trim().toUpperCase();
    if (curUpper === 'INR') {
      next = { ...next, in_inr: '' };
    } else if ((amtChanged || curChanged) && !manualInInrRef.current) {
      const rate = resolveStoredExchangeRate(next.student_id, curUpper, payments);
      const derived = deriveInrFromForeignAmount(next.amount, rate);
      if (derived) next = { ...next, in_inr: derived };
      else if (curChanged || !String(next.amount || '').trim()) next = { ...next, in_inr: '' };
    }
    valuesRef.current = next;
    setValuesState(next);
    if (!pendingRef.current) {
      setIdempEntry((cur) => resolveIdempotencyEntry(cur, next, false));
    }
  }, [payments]);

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
      if (pendingForStudent) { hydratePending(pendingForStudent); return; }
    }
    const anyPending = getPendingPayment(adminId);
    if (anyPending && !activeStudentId) hydratePending(anyPending);
    else if (!anyPending && pendingRef.current) {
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
    if (studentPending) { hydratePending(studentPending); return; }
    const cur = resolveStudentPackageCurrency(stuId, packages);
    const curUpper = String(cur || 'INR').trim().toUpperCase();
    manualInInrRef.current = false;
    const rate = curUpper !== 'INR' ? resolveStoredExchangeRate(stuId, curUpper, payments) : null;
    const nextInInr = curUpper === 'INR' ? '' : deriveInrFromForeignAmount(valuesRef.current.amount, rate);
    const nextValues: PaymentFormValues = { ...valuesRef.current, student_id: stuId, currency: cur, in_inr: nextInInr };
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
  }, [adminId, hydratePending, packages, payments]);

  return {
    values, setValues, idempKey: idempEntry.key, idempEntry, currentPending, setCurrentPending,
    handleStudentChange, handleDismissPending: resetToFreshDefaults, handlePaymentSaved: resetToFreshDefaults,
    rotateIdempotencyKey,
  };
}

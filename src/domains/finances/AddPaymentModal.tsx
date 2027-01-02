import React, { useState, useEffect } from 'react';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { Student } from '../students/studentTypes';
import { fetchStudents } from '../students/studentApi';
import { recordPayment } from '../payments/paymentApi';
import { formatCurrency } from '../../lib/currencyFormat';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { PaymentFormErrors, validatePaymentForm } from './paymentFormValidation';
import { PaymentFormFields } from './PaymentFormFields';
import { checkOverpayment } from './overpaymentCheck';
import { removePendingPayment } from './paymentIdempotency';
import { getAdminScope } from './paymentAdminScope';
import { useAuth } from '../../auth/AuthProvider';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { applyPaymentPatchToDashboard, applyPaymentPatchToFinances } from '../students/studentCachePatch';
import { buildOptimisticPayment, runOptimisticPayment } from '../students/studentOptimistic';
import { UnverifiedPaymentNotice } from './UnverifiedPaymentNotice';
import { usePaymentModalForm } from './usePaymentModalForm';
import { getPaymentSchedulePreview, persistFailedPayment } from './paymentScheduleHelper';
import { isIdempotencyConflictError } from './paymentIdempotencyState';
import { backdropStyle, dialogStyle, headerStyle, closeButtonStyle, serverErrorStyle, actionRowStyle } from './paymentModalStyles';
import styles from './financesPage.module.css';

interface AddPaymentModalProps {
  isOpen: boolean;
  token?: string | null;
  packages: Package[];
  payments?: Payment[];
  onClose: () => void;
  onSuccess: (message: string, patchedCache?: boolean) => Promise<void>;
}

export const AddPaymentModal: React.FC<AddPaymentModalProps> = ({
  isOpen, token, packages, payments = [], onClose, onSuccess,
}) => {
  const { user } = useAuth();
  const appData = useOptionalAppData();
  const adminId = getAdminScope(user?.email);
  const [students, setStudents] = useState<Student[]>(() => appData?.dashboardData?.students || []);
  const [errors, setErrors] = useState<PaymentFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [overpaymentWarning, setOverpaymentWarning] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scheduleClasses, setScheduleClasses] = useState(true);

  const { values, setValues, idempKey, currentPending, setCurrentPending, handleStudentChange, handleDismissPending, handlePaymentSaved, rotateIdempotencyKey } = usePaymentModalForm(isOpen, packages, adminId, payments);

  useEffect(() => {
    if (!isOpen) return;
    setScheduleClasses(true);
    const cached = appData?.dashboardData?.students;
    if (cached && cached.length > 0) setStudents(cached);
    else fetchStudents({}, token).then(setStudents).catch(() => {});
  }, [isOpen, token, appData?.dashboardData?.students]);

  if (!isOpen) return null;

  const schedulePreview = getPaymentSchedulePreview(values.student_id, values.amount, values.currency, values.in_inr, packages, payments);
  const shouldScheduleClasses = Boolean(schedulePreview && scheduleClasses && schedulePreview.classesCovered >= 1);

  const handleExecuteSubmit = async (confirmedOverpay = false) => {
    setServerError(null);
    const { isValid, errors: valErrors } = validatePaymentForm(values);
    if (!isValid) { setErrors(valErrors); return; }

    const numAmount = Number(values.amount);
    const isForeign = values.currency.toUpperCase() !== 'INR';
    const numInInr = isForeign ? Number(values.in_inr) : numAmount;
    if (!confirmedOverpay && values.student_id && numAmount > 0) {
      const overpay = checkOverpayment(numAmount, values.currency, values.student_id, packages, payments, isForeign ? numInInr : undefined);
      if (overpay.isOverpayment) { setOverpaymentWarning(overpay.warningMessage); return; }
    }
    setOverpaymentWarning(null);

    const selStudent = students.find((s) => s.student_id === values.student_id);
    const studentName = selStudent ? selStudent.student_name : values.student_id;

    const payInput = {
      student_id: values.student_id, student_name: studentName, amount: numAmount, currency: values.currency.toUpperCase(),
      in_inr: numInInr, payment_date: values.payment_date, payment_method: 'RECORDED', idempotency_key: idempKey,
      schedule_classes: shouldScheduleClasses,
    };
    const formattedAmt = formatCurrency(numAmount, true, values.currency.toUpperCase());

    const basePending = { idempotency_key: idempKey, student_id: values.student_id, student_name: studentName, amount: numAmount, currency: values.currency.toUpperCase(), in_inr: numInInr, payment_date: values.payment_date };

    if (appData?.dashboardData && !currentPending && !shouldScheduleClasses) {
      const tempPay = buildOptimisticPayment(values.student_id, studentName, numAmount, values.currency, numInInr, values.payment_date);
      runOptimisticPayment(appData, tempPay, () => recordPayment(payInput, token), () => removePendingPayment(idempKey, adminId), (err) => {
        if (isIdempotencyConflictError(err)) rotateIdempotencyKey();
        persistFailedPayment(err, basePending, adminId);
      });
      handlePaymentSaved();
      void onSuccess(`Payment of ${formattedAmt} for ${studentName} recorded.`, true);
      return;
    }

    setIsSubmitting(true);
    try {
      const savedPayment = await recordPayment(payInput, token);
      const scheduledN = Number(savedPayment.classes_scheduled) || 0;
      const patchedStore = Boolean(appData?.dashboardData) && !shouldScheduleClasses;
      if (shouldScheduleClasses) { invalidateAppData('all'); void appData?.refreshAppData?.(token); }
      else if (patchedStore) appData?.updateDashboardCache((prev) => applyPaymentPatchToDashboard(prev, savedPayment));
      else if (appData?.financesData && appData?.updateFinancesCache) appData.updateFinancesCache((prev) => applyPaymentPatchToFinances(prev, savedPayment));
      else invalidateAppData('all');
      removePendingPayment(idempKey, adminId); handlePaymentSaved();
      const msg = scheduledN > 0 ? `Payment of ${formattedAmt} recorded. ${scheduledN} classes scheduled.` : `Payment of ${formattedAmt} for ${studentName} recorded successfully.`;
      await onSuccess(msg, patchedStore || (Boolean(appData?.financesData) && !shouldScheduleClasses));
    } catch (err: unknown) {
      if (isIdempotencyConflictError(err)) rotateIdempotencyKey();
      const pendingObj = persistFailedPayment(err, { ...basePending, dispatched_at: currentPending?.dispatched_at }, adminId);
      if (pendingObj) setCurrentPending(pendingObj);
      setServerError((err as Error).message || 'Payment submission failed.');
    } finally { setIsSubmitting(false); }
  };

  const onDismiss = () => { removePendingPayment(idempKey, adminId); handleDismissPending(); setServerError(null); };
  const isFrozen = Boolean(currentPending);
  const selStudentName = students.find((s) => s.student_id === values.student_id)?.student_name || values.student_id;

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} closeDisabled={isSubmitting} ariaLabelledBy="add-payment-title" backdropStyle={backdropStyle} panelStyle={dialogStyle}>
      <div style={headerStyle}><h3 id="add-payment-title" className={styles.modalTitle}>Record Student Payment</h3><button type="button" onClick={onClose} disabled={isSubmitting} style={closeButtonStyle} aria-label="Close">✕</button></div>
      {isFrozen && currentPending && <UnverifiedPaymentNotice amount={Number(values.amount) || 0} currency={values.currency} studentName={selStudentName} persistenceClass={currentPending.persistence_class} dispatchedAt={currentPending.dispatched_at} onRetry={() => handleExecuteSubmit(true)} onDismiss={onDismiss} isRetrying={isSubmitting} />}
      {serverError && !isFrozen && <div style={serverErrorStyle}>⚠️ {serverError}</div>}
      {overpaymentWarning && !isFrozen && (
        <div className={styles.overpayBox}>
          <div className={styles.overpayTitle}>⚠️ {overpaymentWarning}</div>
          <div className={styles.overpayActions}><Button size="sm" variant="primary" type="button" onClick={() => handleExecuteSubmit(true)} disabled={isSubmitting}>Confirm</Button><Button size="sm" variant="secondary" type="button" onClick={() => setOverpaymentWarning(null)} disabled={isSubmitting}>Go back</Button></div>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); handleExecuteSubmit(false); }} noValidate className={styles.modalForm}>
        <PaymentFormFields values={values} errors={errors} students={students} packages={packages} payments={payments} scheduleClasses={scheduleClasses} onScheduleClassesChange={setScheduleClasses} onStudentChange={(id) => { handleStudentChange(id); setScheduleClasses(true); setOverpaymentWarning(null); setErrors((p) => ({ ...p, student_id: undefined })); }} onValuesChange={(vals) => { setValues(vals); setOverpaymentWarning(null); }} disabled={isSubmitting || isFrozen} />
        {!isFrozen && <div style={actionRowStyle}><Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>Cancel</Button><Button variant="primary" type="submit" isLoading={isSubmitting}>Save Payment</Button></div>}
      </form>
    </ModalPortal>
  );
};

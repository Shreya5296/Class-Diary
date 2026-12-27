import React, { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData } from '../../context/AppDataContext';
import { refreshAppDataStore } from '../../context/appDataState';
import { startOptimisticRenewal } from '../students/studentOptimistic';
import { Student } from '../students/studentTypes';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { RenewalFormData, RenewalResult, RenewalStudentSummary } from './packageRenewalTypes';
import { renewStudentPackage } from './renewalApi';
import { useStudentRenewalForm } from './useStudentRenewalForm';
import { applyRenewalDerivedFields } from './renewalCalculations';
import { RenewalStudentSelectStep } from './RenewalStudentSelectStep';
import { RenewalCurrentSummaryStep } from './RenewalCurrentSummaryStep';
import { RenewalPackageDetailsStep } from './RenewalPackageDetailsStep';
import { RenewalScheduleStep } from './RenewalScheduleStep';
import { RenewalPaymentStep } from './RenewalPaymentStep';
import { RenewalConfirmationStep } from './RenewalConfirmationStep';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { FormSkeleton } from '../../components/feedback/Skeleton';
import modalStyles from '../students/studentsPage.module.css';
import styles from './renewalModal.module.css';

interface StudentRenewalModalProps {
  initialStudent?: Student | null;
  onSuccess: (result: RenewalResult, message: string) => Promise<void>;
  onClose: () => void;
}

function getOrInitIdempKey(sid?: string): string {
  const k = `renewal_idemp_key_${sid || 'pending'}`;
  const mk = () => `idemp_ren_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try { return sessionStorage.getItem(k) || (() => { const f = mk(); sessionStorage.setItem(k, f); return f; })(); } catch { return mk(); }
}

function clearActiveIdempKey(sid?: string) {
  try { sessionStorage.removeItem(`renewal_idemp_key_${sid || 'pending'}`); } catch (e) {}
}

export const StudentRenewalModal: React.FC<StudentRenewalModalProps> = ({ initialStudent, onSuccess, onClose }) => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const inFlightRef = React.useRef(false);
  const frozenRef = React.useRef(false);
  const { student, selectStudent, step, setStep, loadingSummary, summary, formData, setFormData } = useStudentRenewalForm(initialStudent, token, frozenRef);
  const [submitting, setSubmitting] = useState(false);
  const [frozenConfirm, setFrozenConfirm] = useState<{ summary: RenewalStudentSummary; formData: RenewalFormData } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const sid = student?.student_id || initialStudent?.student_id;
  const [idempKey, setIdempKey] = useState(() => getOrInitIdempKey(sid));

  const handleNext = () => {
    setServerError(null);
    if (step === 1 && !student) { setServerError('Please select a student to continue.'); return; }
    if (step === 3 && (!formData.new_classes_purchased || Number(formData.new_classes_purchased) <= 0)) {
      setServerError('Number of newly purchased classes must be greater than zero.'); return;
    }
    setStep((s) => Math.min(6, s + 1));
  };

  const handleBack = () => { setServerError(null); frozenRef.current = false; setFrozenConfirm(null); setStep((s) => Math.max(1, s - 1)); };
  const handleSafeClose = () => { if (!submitting && !inFlightRef.current) onClose(); };

  const handleSubmit = async () => {
    if (submitting || inFlightRef.current) return;
    if (!formData.confirmed) { setServerError('Please check the confirmation box to confirm the renewal.'); return; }
    setServerError(null);
    inFlightRef.current = true;
    frozenRef.current = true;
    setSubmitting(true);
    const effectiveKey = idempKey || getOrInitIdempKey(sid);
    setIdempKey(effectiveKey);
    const derivedCtx = { sessions: summary?.sessions, studentId: student?.student_id, oldScheduleStr: summary?.package?.class_schedule };
    const submitData = frozenConfirm ? { ...frozenConfirm.formData, confirmed: formData.confirmed } : applyRenewalDerivedFields(formData, derivedCtx);
    if (!frozenConfirm && summary) setFrozenConfirm({ summary, formData: submitData });
    const opt = (appData?.dashboardData && student) ? startOptimisticRenewal(appData, student, submitData, { sessions: summary?.sessions, oldScheduleStr: summary?.package?.class_schedule }) : null;
    try {
      const res = await renewStudentPackage(submitData, token, effectiveKey);
      if (!res?.package || (res as { success?: boolean }).success === false || res.idempotentRetry) {
        throw new Error('Renewal was not saved. Please check the details and retry.');
      }
      clearActiveIdempKey(sid);
      if (opt) opt.commit(res);
      await onSuccess(res, `Renewal confirmed for ${res.student_name}: ${res.new_classes_purchased} classes added. New available balance: ${res.new_available_balance} classes.${res.unscheduled_message ? ` ${res.unscheduled_message}` : ''}`);
      if (opt) try { await (appData?.refreshAppData ? appData.refreshAppData(token) : refreshAppDataStore()); } catch { /* cached */ }
      onClose();
    } catch (err: unknown) {
      if (opt) opt.rollback(err);
      inFlightRef.current = false;
      setServerError((err as Error).message || 'Renewal failed. Please check inputs and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal isOpen onClose={handleSafeClose} closeDisabled={submitting} backdropClassName={modalStyles.modalBackdrop} panelClassName={modalStyles.modalDialog}>
      <div className={modalStyles.modalHeader}>
          <div>
            <h3 className={modalStyles.modalTitle}>Student Package Renewal &amp; Re-enrolment</h3>
            <span className={modalStyles.modalSubtitle}>
              Step {step} of 6 {student ? `· ${student.student_name || student.full_name} (${formatDisplayStudentId(student.student_id)})` : ''}
            </span>
          </div>
          <button type="button" className={modalStyles.modalCloseBtn} onClick={handleSafeClose} disabled={submitting} aria-label="Close dialog">✕</button>
        </div>

        <div className={styles.modalBody}>
          {serverError && <div className={styles.serverError}>⚠️ {serverError}</div>}
          {step === 1 && <RenewalStudentSelectStep selectedStudent={student} onSelectStudent={(s) => { frozenRef.current = false; setFrozenConfirm(null); selectStudent(s); setIdempKey(getOrInitIdempKey(s.student_id)); }} token={token} />}
          {loadingSummary && step > 1 && <FormSkeleton />}
          {!loadingSummary && summary && (
            <>
              {step === 2 && <RenewalCurrentSummaryStep summary={summary} />}
              {step === 3 && <RenewalPackageDetailsStep data={formData} derivedCtx={{ sessions: summary.sessions, studentId: student?.student_id, oldScheduleStr: summary.package?.class_schedule }} onChange={(f, v) => setFormData((p) => ({ ...p, [f]: v }))} />}
              {step === 4 && (
                <RenewalScheduleStep
                  schedules={formData.schedules}
                  classDuration={formData.class_duration}
                  startDate={formData.start_date}
                  onChangeSchedules={(s) => setFormData((p) => applyRenewalDerivedFields({ ...p, schedules: s }, { sessions: summary.sessions, studentId: student?.student_id, oldScheduleStr: summary.package?.class_schedule }))}
                  onStartDateChange={(d) => setFormData((p) => applyRenewalDerivedFields({ ...p, start_date: d }, { sessions: summary.sessions, studentId: student?.student_id, oldScheduleStr: summary.package?.class_schedule }))}
                />
              )}
              {step === 5 && <RenewalPaymentStep payment={formData.payment} packagePrice={formData.package_price} currency={formData.currency} onChange={(pay) => setFormData((p) => ({ ...p, payment: pay }))} />}
              {step === 6 && <RenewalConfirmationStep summary={frozenConfirm?.summary || summary} data={frozenConfirm?.formData || formData} onConfirmChange={(c) => { setFormData((p) => ({ ...p, confirmed: c })); setFrozenConfirm((fc) => (fc ? { ...fc, formData: { ...fc.formData, confirmed: c } } : fc)); }} />}
            </>
          )}
        </div>

        <div className={styles.modalFooter}>
          <div>{step > 1 && <Button variant="outline" type="button" onClick={handleBack} disabled={submitting}>Back</Button>}</div>
          <div className={styles.footerActions}>
            <Button variant="secondary" type="button" onClick={handleSafeClose} disabled={submitting}>Cancel</Button>
            {step < 6 ? (
              <Button variant="primary" type="button" onClick={handleNext} disabled={step === 1 && !student}>Next Step</Button>
            ) : (
              <Button variant="primary" type="button" onClick={handleSubmit} isLoading={submitting} disabled={!formData.confirmed || submitting}>Confirm &amp; Apply Renewal</Button>
            )}
          </div>
        </div>
    </ModalPortal>
  );
};

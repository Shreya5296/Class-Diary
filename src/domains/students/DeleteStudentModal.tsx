import React, { useState, useEffect } from 'react';
import { Student } from './studentTypes';
import { ClassSession } from '../classes/classTypes';
import { Package } from '../packages/packageTypes';
import { Payment } from '../payments/paymentTypes';
import { fetchClasses } from '../classes/classApi';
import { fetchPackages } from '../packages/packageApi';
import { fetchPayments } from '../payments/paymentApi';
import { deleteStudent } from './studentApi';
import { formatDeleteResultMessage, classifyStudentClassesForDelete } from './deleteStudentMessage';
import { invalidateAppData, useOptionalAppData } from '../../context/AppDataContext';
import { Button } from '../../components/buttons/Button';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatClassCount } from '../../lib/textFormat';
import formStyles from '../../components/forms/forms.module.css';
import styles from './studentsPage.module.css';
import modalStyles from './studentForms.module.css';

interface DeleteStudentModalProps {
  isOpen: boolean;
  student: Student;
  token?: string | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const DeleteStudentModal: React.FC<DeleteStudentModalProps> = ({
  isOpen, student, token, onClose, onSuccess,
}) => {
  const appData = useOptionalAppData();
  const [classes, setClasses] = useState<ClassSession[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const studentName = (student.student_name || student.full_name || '').trim();

  useEffect(() => {
    if (!isOpen) return;
    setNameInput(''); setError(null);
    const dash = appData?.dashboardData;
    const cachedPayments = appData?.financesData?.payments || dash?.payments;
    if (dash && cachedPayments) {
      setClasses((dash.classes || []).filter((c) => c.student_id === student.student_id));
      setPackages((dash.packages || []).filter((p) => p.student_id === student.student_id));
      setPayments(cachedPayments.filter((p) => p.student_id === student.student_id));
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      fetchClasses(student.student_id, token).catch(() => []),
      fetchPackages(student.student_id, token).catch(() => []),
      fetchPayments(student.student_id, undefined, token).catch(() => []),
    ]).then(([cls, pkgs, pays]) => {
      setClasses(cls); setPackages(pkgs); setPayments(pays); setLoading(false);
    });
  }, [isOpen, student.student_id, token, appData?.dashboardData, appData?.financesData?.payments]);

  if (!isOpen) return null;

  const { upcomingUnmarked, attended, notAttended, cancelled } = classifyStudentClassesForDelete(classes);
  const totalPaymentsAmount = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const payCurrency = payments[0]?.currency || 'INR';
  const isNameMatched = nameInput.trim() === studentName;

  const handleDelete = async () => {
    if (!isNameMatched || isDeleting) return;
    setIsDeleting(true); setError(null);
    try {
      const res = await deleteStudent(student.student_id, token);
      if (appData?.dashboardData) {
        const sid = student.student_id;
        appData.updateDashboardCache((prev) => (prev ? {
          ...prev,
          students: (prev.students || []).filter((s) => s.student_id !== sid), classes: (prev.classes || []).filter((c) => c.student_id !== sid),
          schedules: (prev.schedules || []).filter((sc) => sc.student_id !== sid), packages: (prev.packages || []).filter((p) => p.student_id !== sid),
          payments: (prev.payments || []).filter((p) => p.student_id !== sid), fees: (prev.fees || []).filter((f) => f.student_id !== sid),
        } : prev));
      } else invalidateAppData('all');
      const counts = (res && (res.data || res)) || {};
      const { message } = formatDeleteResultMessage(
        { classesCount: classes.length, packagesCount: packages.length, paymentsCount: payments.length },
        counts
      );
      onSuccess(message);
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to delete student.');
      setIsDeleting(false);
    }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose} closeDisabled={isDeleting} ariaLabelledBy="delete-student-dialog-title" backdropClassName={styles.modalBackdrop} panelClassName={styles.deleteDialog}>
      <div className={styles.profileTopBar}>
          <h3 id="delete-student-dialog-title" className={styles.deleteTitle}>Delete Student Record</h3>
          <button type="button" onClick={onClose} disabled={isDeleting} className={styles.modalCloseBtn}>✕</button>
        </div>

        {error && <div className={styles.deleteError}>⚠️ {error}</div>}

        <p className={modalStyles.deletePrompt}>
          Are you sure you want to delete <strong>{studentName}</strong> ({student.student_id})? This action cannot be undone.
        </p>

        <div className={styles.deleteBreakdown}>
          <div className={modalStyles.deleteHeading}>Items to be permanently removed:</div>
          {loading ? (
            <div className={modalStyles.deleteLoading}>Loading student records…</div>
          ) : (
            <ul className={styles.deleteList}>
              <li>Student Profile: <strong>{studentName}</strong> ({student.student_id})</li>
              <li><strong>{formatClassCount(classes.length)}</strong> ({upcomingUnmarked} upcoming unmarked / {attended} attended / {notAttended} not attended / {cancelled} cancelled)</li>
              <li><strong>{packages.length}</strong> package record{packages.length === 1 ? '' : 's'}</li>
              <li><strong>{payments.length}</strong> payment record{payments.length === 1 ? '' : 's'} ({formatCurrency(totalPaymentsAmount, true, payCurrency)})</li>
            </ul>
          )}
        </div>

        <div className={modalStyles.confirmGroup}>
          <label className={`${formStyles.label} ${modalStyles.confirmLabel}`}>
            Type <strong>{studentName}</strong> to confirm:
          </label>
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder={`Type "${studentName}"`}
            disabled={isDeleting || loading}
            className={formStyles.input}
          />
        </div>

        <div className={modalStyles.deleteConfirmActions}>
          <Button variant="secondary" onClick={onClose} disabled={isDeleting}>Cancel</Button>
          <Button variant="danger" onClick={handleDelete} disabled={!isNameMatched || isDeleting || loading} isLoading={isDeleting}>
            Delete Student Forever
          </Button>
        </div>
    </ModalPortal>
  );
};

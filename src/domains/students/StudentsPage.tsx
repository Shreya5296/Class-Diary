import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { Student } from './studentTypes';
import { fetchStudents } from './studentApi';
import { StudentToolbar } from './StudentToolbar';
import { StudentList } from './StudentList';
import { EditStudentModal } from './EditStudentModal';
import { AddStudentModal } from './AddStudentModal';
import { SetStudentPasswordModal } from './SetStudentPasswordModal';
import { GenerateMissingPasswordsModal } from './GenerateMissingPasswordsModal';
import { useStudentPasswordProvisioning } from './useStudentPasswordProvisioning';
import { StudentProfilePage } from './StudentProfilePage';
import { StudentRenewalModal } from '../packages/StudentRenewalModal';
import { RenewalResult } from '../packages/packageRenewalTypes';
import { StudentsTableSkeleton } from '../../components/feedback/Skeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { PageHeader } from '../../layout/PageHeader';
import { StudentStatusTab, filterStudentsByTab } from './studentStatusClassifier';
import { useStudentAggregates } from './useStudentAggregates';
import { useOptionalAppData } from '../../context/AppDataContext';
import { upsertStudentList } from './studentCachePatch';
import { filterStudentsInMemory } from './studentSearchFilter';
import styles from './studentsPage.module.css';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';

export const StudentsPage: React.FC = () => {
  usePageTitle('Students Directory');
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const hasSharedStore = Boolean(appData);
  const [localStudents, setLocalStudents] = useState<Student[]>([]);
  const [localAllStudents, setLocalAllStudents] = useState<Student[]>([]);
  const [localLoading, setLocalLoading] = useState(() => !hasSharedStore);
  const [localError, setLocalError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null); const [refreshKey, setRefreshKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState(''); const debouncedQuery = useDebouncedValue(searchQuery, 300);
  const [activeTab, setActiveTab] = useState<StudentStatusTab>('ACTIVE'); const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null); const [passwordStudent, setPasswordStudent] = useState<Student | null>(null);
  const [renewingStudent, setRenewingStudent] = useState<Student | null>(null); const [isRenewing, setIsRenewing] = useState(false); const [isCreating, setIsCreating] = useState(false);
  const allStudents = hasSharedStore ? (appData?.dashboardData?.students || []) : (localAllStudents.length > 0 ? localAllStudents : localStudents);
  const students = useMemo(
    () => (hasSharedStore ? filterStudentsInMemory(allStudents, debouncedQuery) : localStudents),
    [hasSharedStore, allStudents, debouncedQuery, localStudents]
  );
  const loading = hasSharedStore ? (!appData?.dashboardData && !appData?.dashboardError) : localLoading;
  const error = hasSharedStore ? (appData?.dashboardError || null) : localError;

  const studentIds = useMemo(() => allStudents.map((s) => s.student_id), [allStudents]);
  const aggregates = useStudentAggregates(studentIds, token);

  const loadStudents = async (isCancelled?: () => boolean) => {
    if (hasSharedStore) { await (appData?.refreshAppData ? appData.refreshAppData(token) : appData?.getDashboard(token, true)); return; }
    setLocalLoading(true); setLocalError(null);
    try {
      const stuList = await fetchStudents({ query: debouncedQuery }, token);
      if (!isCancelled?.()) { setLocalStudents(stuList); if (!debouncedQuery.trim()) setLocalAllStudents(stuList); }
    } catch (err: unknown) { if (!isCancelled?.()) setLocalError((err as Error).message || 'Failed to load students'); }
    finally { if (!isCancelled?.()) setLocalLoading(false); }
  };
  useEffect(() => { if (hasSharedStore) return; let cancelled = false; void loadStudents(() => cancelled); return () => { cancelled = true; }; }, [hasSharedStore, debouncedQuery, token]);
  useEffect(() => { globalThis.document?.querySelector?.('main')?.scrollTo?.({ top: 0 }); globalThis.window?.scrollTo?.(0, 0); }, [selectedStudent?.student_id]);
  const activeCount = useMemo(() => filterStudentsByTab(allStudents, 'ACTIVE', aggregates.getStudentBalance, aggregates.getStudentLastCompletedDate).length, [allStudents, aggregates.getStudentBalance, aggregates.getStudentLastCompletedDate]);
  const inactiveCount = useMemo(() => filterStudentsByTab(allStudents, 'INACTIVE', aggregates.getStudentBalance, aggregates.getStudentLastCompletedDate).length, [allStudents, aggregates.getStudentBalance, aggregates.getStudentLastCompletedDate]);
  const handleStatusFilterChange = (val: string) => setActiveTab(val === 'ACTIVE' ? 'ACTIVE' : val === 'INACTIVE' ? 'INACTIVE' : val === 'HOLD' ? 'HOLD' : 'ALL');
  const handleFeedback = (msg: string, skipRefetch = false) => {
    setFeedback(msg); setRefreshKey((k) => k + 1); setTimeout(() => setFeedback(null), 4000);
    if (!skipRefetch) { if (hasSharedStore) void loadStudents(); else { void loadStudents(); aggregates.refetch(); } }
  };
  const pwProv = useStudentPasswordProvisioning({ token, hasSharedStore, updateDashboardCache: appData?.updateDashboardCache, setLocalStudents, setLocalAllStudents, onFeedback: handleFeedback });
  const handleEditSuccess = async (updated: Student, msg: string) => {
    setEditingStudent(null);
    const liveUpdated = hasSharedStore ? ((appData?.dashboardData?.students || []).find((s) => s.student_id === updated.student_id) || updated) : updated;
    if (selectedStudent) setSelectedStudent(liveUpdated);
    if (!hasSharedStore && appData?.dashboardData) appData.updateDashboardCache((prev) => (prev ? { ...prev, students: upsertStudentList(prev.students || [], liveUpdated) } : prev));
    handleFeedback(msg || 'Student details saved successfully', hasSharedStore);
  };
  const handleRegistrationSuccess = async (s: Student, msg: string) => {
    setIsCreating(false);
    if (appData?.dashboardData) { if (!hasSharedStore) setLocalStudents((prev) => upsertStudentList(prev, s)); handleFeedback(msg, true); return; }
    handleFeedback(msg);
  };
  const handleRenewalSuccess = async (res: RenewalResult, msg: string) => {
    setIsRenewing(false); setRenewingStudent(null);
    if (hasSharedStore && appData?.dashboardData && res?.student_id) {
      const isOpt = String(res.package?.package_id || '').startsWith('opt_ren_');
      if (!isOpt) appData.updateDashboardCache((prev) => prev ? {
        ...prev,
        packages: res.package && !prev.packages?.some((p) => p.package_id === res.package?.package_id) ? [...(prev.packages || []), res.package as any] : (prev.packages || []),
        payments: res.payment && !prev.payments?.some((p) => p.payment_id === res.payment?.payment_id) ? [res.payment as any, ...(prev.payments || [])] : (prev.payments || []),
      } : prev);
      handleFeedback(msg, true); if (selectedStudent?.student_id === res.student_id) setSelectedStudent((p) => (p ? { ...p, status: res.status || 'ACTIVE' } : p)); return;
    }
    handleFeedback(msg); if (selectedStudent && !hasSharedStore) { const r = await fetchStudents({ query: selectedStudent.student_id }, token); if (r.length > 0) setSelectedStudent(r[0]); }
  };

  const banner = feedback && <div className={styles.feedbackBanner}>✓ {feedback}</div>;
  const closeRenewal = () => { setIsRenewing(false); setRenewingStudent(null); };
  if (selectedStudent) {
    const liveSelected = hasSharedStore ? ((appData?.dashboardData?.students || []).find((s) => s.student_id === selectedStudent.student_id) || selectedStudent) : selectedStudent;
    return (
      <div>{banner}
        <StudentProfilePage
          student={liveSelected} onBack={() => { setSelectedStudent(null); if (!hasSharedStore) { void loadStudents(); aggregates.refetch(); } }}
          onEdit={() => setEditingStudent(liveSelected)} onRenew={() => { setRenewingStudent(liveSelected); setIsRenewing(true); }}
          onSetPassword={() => setPasswordStudent(liveSelected)} onUpdate={(u) => setSelectedStudent(u)}
          onDeleteSuccess={(msg) => { setSelectedStudent(null); handleFeedback(msg, hasSharedStore); }}
        />
        {editingStudent && <EditStudentModal student={editingStudent} onSuccess={handleEditSuccess} onClose={() => setEditingStudent(null)} />}
        {passwordStudent && <SetStudentPasswordModal student={passwordStudent} onSuccess={(m) => { pwProv.markPasswordsSet([passwordStudent.student_id]); setPasswordStudent(null); handleFeedback(m, true); }} onClose={() => setPasswordStudent(null)} />}
        {isRenewing && <StudentRenewalModal initialStudent={renewingStudent} onSuccess={handleRenewalSuccess} onClose={closeRenewal} />}
      </div>
    );
  }

  const statusDropdownVal = activeTab === 'ACTIVE' ? 'ACTIVE' : activeTab === 'INACTIVE' ? 'INACTIVE' : activeTab === 'HOLD' ? 'HOLD' : '';
  const isInitialLoading = (loading || aggregates.loading) && students.length === 0;

  return (
    <div className={doodleStyles.pageHost}><PageDoodles /><div className={doodleStyles.foreground}>
        <PageHeader title="Students Directory" />
        {banner}
        <StudentToolbar
          searchQuery={searchQuery} onSearchChange={setSearchQuery} activeTab={activeTab} onTabChange={setActiveTab}
          activeCount={activeCount} inactiveCount={inactiveCount} allCount={allStudents.length}
          statusFilter={statusDropdownVal} onStatusFilterChange={handleStatusFilterChange}
          onRenew={() => { setRenewingStudent(null); setIsRenewing(true); }} onAddStudent={() => setIsCreating(true)}
          hasMissingPasswords={students.some((s) => s.has_password === false)}
          onGenerateMissingPasswords={() => void pwProv.handleGenerateMissing()} generatingMissingPasswords={pwProv.genMissingBusy}
        />
        {isCreating && <AddStudentModal onSuccess={handleRegistrationSuccess} onClose={() => setIsCreating(false)} />}
        {editingStudent && <EditStudentModal student={editingStudent} onSuccess={handleEditSuccess} onClose={() => setEditingStudent(null)} />}
        {passwordStudent && <SetStudentPasswordModal student={passwordStudent} onSuccess={(m) => { pwProv.markPasswordsSet([passwordStudent.student_id]); setPasswordStudent(null); handleFeedback(m, true); }} onClose={() => setPasswordStudent(null)} />}
        {pwProv.generatedMissing && <GenerateMissingPasswordsModal items={pwProv.generatedMissing} onClose={pwProv.clearGeneratedMissing} />}
        {isRenewing && <StudentRenewalModal initialStudent={renewingStudent} onSuccess={handleRenewalSuccess} onClose={closeRenewal} />}
        {isInitialLoading && <StudentsTableSkeleton />}
        {error && !loading && students.length === 0 && <ErrorState message={error} onRetry={() => void loadStudents()} />}
        {!isInitialLoading && (
          <StudentList key={refreshKey} students={students} activeTab={activeTab} onTabChange={setActiveTab}
            onSelectStudent={setSelectedStudent} onEditStudent={setEditingStudent} onSetPassword={setPasswordStudent}
            onRenewStudent={(s) => { setRenewingStudent(s); setIsRenewing(true); }} aggregates={aggregates} />
        )}
      </div></div>
  );
};

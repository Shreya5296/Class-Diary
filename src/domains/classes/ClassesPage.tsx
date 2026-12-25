import React, { useState, useEffect } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle';
import { ClassSchedule } from './ClassSchedule';
import { ScheduleClassModal } from './ScheduleClassModal';
import { scheduleClass } from './classApi';
import { ClassSessionInput } from './classTypes';
import { fetchStudents } from '../students/studentApi';
import { Student } from '../students/studentTypes';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData, invalidateAppData } from '../../context/AppDataContext';
import { upsertSessionInList } from './classCachePatch';
import { reportActionError } from '../../context/actionErrorToast';
import { removeSessionById, replaceSessionById } from '../../context/optimisticPatches';
import { ClassSession } from './classTypes';
import { Button } from '../../components/buttons/Button';
import { PageHeader } from '../../layout/PageHeader';
import { consumeClassesNavigationTarget } from './classesNavTarget';
import formStyles from '../../components/forms/forms.module.css';
import styles from './classSchedule.module.css';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';

export const ClassesPage: React.FC = () => {
  usePageTitle('Class Schedule');
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const cachedStudents = appData?.dashboardData?.students;
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialNav] = useState(() => consumeClassesNavigationTarget());
  const [localStudents, setLocalStudents] = useState<Student[]>(() => cachedStudents || []);
  const [selectedStudentId, setSelectedStudentId] = useState(() => initialNav?.studentId || '');
  const students = appData ? (cachedStudents || []) : localStudents;

  const hasAppData = Boolean(appData);
  const ensuredClassesRef = React.useRef(false);
  useEffect(() => {
    if (hasAppData) {
      if (!ensuredClassesRef.current) { ensuredClassesRef.current = true; void appData?.getDashboard(token, false); }
      return;
    }
    fetchStudents({}, token).then(setLocalStudents).catch(() => []);
  }, [hasAppData, token]);

  const handleScheduleSubmit = async (input: ClassSessionInput) => {
    setScheduleError(null);
    if (appData?.dashboardData) {
      const tempId = `opt_cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const stu = students.find((s) => s.student_id === input.student_id);
      const optSession: ClassSession = {
        ...(input as unknown as ClassSession),
        session_id: tempId,
        student_name: input.student_name || stu?.student_name || input.student_id,
        session_status: 'SCHEDULED', status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
        deduct_class: false, class_credit_effect: 'PENDING',
      };
      appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: upsertSessionInList(prev.classes || [], optSession) } : prev));
      setIsScheduleOpen(false);
      scheduleClass(input, token).then((created) => {
        if (created && (created.session_id || created.schedule_date)) {
          const merged: ClassSession = { ...optSession, ...created };
          appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: replaceSessionById(prev.classes || [], tempId, merged) } : prev));
        }
      }).catch((err: unknown) => {
        appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: removeSessionById(prev.classes || [], tempId) } : prev));
        reportActionError('Class not saved', (err as Error)?.message || 'Failed to schedule class session. Changes were reverted.');
      });
      return;
    }
    setFormLoading(true);
    try {
      await scheduleClass(input, token);
      invalidateAppData('dashboard');
      setIsScheduleOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setScheduleError((err as Error).message || 'Failed to schedule class session');
    } finally {
      setFormLoading(false);
    }
  };

  const toolbarRight = (
    <div className={styles.toolbarRight}>
      <select
        id="filter-schedule-student"
        className={`${formStyles.select} ${styles.studentFilterSelect}`}
        value={selectedStudentId}
        onChange={(e) => setSelectedStudentId(e.target.value)}
        aria-label="Filter schedule by student"
      >
        <option value="">All students</option>
        {students.map((s) => (
          <option key={s.student_id} value={s.student_id}>
            {s.student_name || s.full_name} ({s.student_id})
          </option>
        ))}
      </select>
      {selectedStudentId && (
        <Button variant="ghost" onClick={() => setSelectedStudentId('')}>
          ✕ Clear
        </Button>
      )}
      <Button variant="primary" onClick={() => { setScheduleError(null); setIsScheduleOpen(true); }}>
        + Schedule Class
      </Button>
    </div>
  );

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div className={doodleStyles.foreground}>
        <PageHeader title="Class Schedule" />
        <ClassSchedule
          key={refreshKey}
          studentId={selectedStudentId || undefined}
          initialTab={initialNav?.tab}
          onRefreshTrigger={refreshKey}
          toolbarRight={toolbarRight}
        />
        <ScheduleClassModal
          isOpen={isScheduleOpen}
          studentId={selectedStudentId || undefined}
          isLoading={formLoading}
          error={scheduleError}
          onSubmit={handleScheduleSubmit}
          onClose={() => { if (!formLoading) { setIsScheduleOpen(false); setScheduleError(null); } }}
        />
      </div>
    </div>
  );
};

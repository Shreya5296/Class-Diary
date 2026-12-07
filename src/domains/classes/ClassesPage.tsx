import React, { useState, useEffect } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle';
import { ClassSchedule } from './ClassSchedule';
import { ClassSessionForm } from './ClassSessionForm';
import { scheduleClass } from './classApi';
import { ClassSessionInput } from './classTypes';
import { fetchStudents } from '../students/studentApi';
import { Student } from '../students/studentTypes';
import { useAuth } from '../../auth/AuthProvider';
import { useOptionalAppData, invalidateAppData } from '../../context/AppDataContext';
import { Button } from '../../components/buttons/Button';
import { PageHeader } from '../../layout/PageHeader';
import { PageCard } from '../../components/layout/PageCard';
import { consumeClassesNavigationTarget } from './classesNavTarget';
import formStyles from '../../components/forms/forms.module.css';
import styles from './classSchedule.module.css';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';

export const ClassesPage: React.FC = () => {
  usePageTitle('Class Schedule & Attendance');
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const cachedStudents = appData?.dashboardData?.students;
  const [isScheduling, setIsScheduling] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialNav] = useState(() => consumeClassesNavigationTarget());
  const [students, setStudents] = useState<Student[]>(() => cachedStudents || []);
  const [selectedStudentId, setSelectedStudentId] = useState(() => initialNav?.studentId || '');

  useEffect(() => {
    fetchStudents({}, token).then(setStudents).catch(() => []);
  }, [token]);

  const handleScheduleSubmit = async (input: ClassSessionInput) => {
    setFormLoading(true);
    setScheduleError(null);
    try {
      await scheduleClass(input, token);
      invalidateAppData('dashboard');
      setIsScheduling(false);
      setRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      setScheduleError((err as Error).message || 'Failed to schedule class session');
    } finally {
      setFormLoading(false);
    }
  };

  const scheduleForm = isScheduling && (
    <PageCard padding="lg" className={styles.scheduleFormCard}>
      <h3 className={styles.scheduleFormTitle}>Schedule New Class Session</h3>
      {scheduleError && (
        <div className={styles.scheduleErrorBanner}>⚠️ {scheduleError}</div>
      )}
      <ClassSessionForm
        studentId={selectedStudentId || undefined}
        onSubmit={handleScheduleSubmit}
        onCancel={() => { setIsScheduling(false); setScheduleError(null); }}
        isLoading={formLoading}
      />
    </PageCard>
  );

  const toolbarRight = (
    <div className={styles.toolbarRight}>
      <select
        id="filter-schedule-student"
        className={`${formStyles.select} ${styles.studentFilterSelect}`}
        value={selectedStudentId}
        onChange={(e) => setSelectedStudentId(e.target.value)}
        aria-label="Filter schedule by student"
      >
        <option value="">All Students (Showing all classes)</option>
        {students.map((s) => (
          <option key={s.student_id} value={s.student_id}>
            {s.student_name || s.full_name} ({s.student_id})
          </option>
        ))}
      </select>
      {selectedStudentId && (
        <Button variant="ghost" size="sm" onClick={() => setSelectedStudentId('')} className={styles.toolbarBtn}>
          ✕ Clear
        </Button>
      )}
      <Button variant="primary" size="md" onClick={() => setIsScheduling(!isScheduling)} className={styles.toolbarBtn}>
        {isScheduling ? 'Cancel' : '+ Schedule Class'}
      </Button>
    </div>
  );

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles count={4} />
      <div className={doodleStyles.foreground}>
        <PageHeader title="Class Schedule & Attendance" />
        <ClassSchedule
          key={`${refreshKey}_${selectedStudentId}`}
          studentId={selectedStudentId || undefined}
          initialTab={initialNav?.tab}
          onRefreshTrigger={refreshKey}
          toolbarRight={toolbarRight}
          scheduleForm={scheduleForm}
        />
      </div>
    </div>
  );
};

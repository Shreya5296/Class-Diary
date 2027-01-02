import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { fetchStudentPortalData } from './studentPortalApi';
import { StudentPortalData } from './studentPortalTypes';
import { StudentPortalSidebar, StudentPortalSection } from './StudentPortalSidebar';
import { StudentPortalHome } from './StudentPortalHome';
import { StudentPortalClassesCard } from './StudentPortalClassesCard';
import { StudentPortalPayments } from './StudentPortalPayments';
import { StudentChangePasswordModal } from './StudentChangePasswordModal';
import { ErrorState } from '../../components/feedback/ErrorState';
import { DashboardSkeleton } from '../../components/feedback/Skeleton';
import { PageDoodles } from '../../components/decor/PageDoodles';
import sidebarStyles from './studentPortalSidebar.module.css';

export const StudentPortalPage: React.FC = () => {
  usePageTitle('Student Portal');
  const { user, token, signOut } = useAuth();
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<StudentPortalSection>('home');
  const [pwModalOpen, setPwModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStudentPortalData(token);
      setData(res);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Unable to load your class information.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const studentName = data?.student.student_name || user?.name || 'Student';
  const studentId = data?.student.student_id || user?.studentId || '';

  return (
    <div className={sidebarStyles.shell}>
      <StudentPortalSidebar
        activeSection={section}
        onNavigate={setSection}
        studentName={studentName}
        studentId={studentId}
        onOpenChangePassword={() => setPwModalOpen(true)}
        onSignOut={signOut}
      />

      <main className={sidebarStyles.mainArea}>
        <PageDoodles />
        <div className={sidebarStyles.content}>
          {loading && <DashboardSkeleton />}
          {error && !loading && <ErrorState message={error} onRetry={() => void load()} />}

          {!loading && !error && data && (
            <>
              {section === 'home' && <StudentPortalHome data={data} />}
              {section === 'classes' && (
                <StudentPortalClassesCard upcomingClasses={data.upcomingClasses} pastClasses={data.pastClasses} />
              )}
              {section === 'payments' && <StudentPortalPayments data={data} />}
            </>
          )}
        </div>
      </main>

      {pwModalOpen && <StudentChangePasswordModal onClose={() => setPwModalOpen(false)} />}
    </div>
  );
};

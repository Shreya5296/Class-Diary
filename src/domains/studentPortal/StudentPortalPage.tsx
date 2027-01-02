import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { fetchStudentPortalData } from './studentPortalApi';
import { StudentPortalData } from './studentPortalTypes';
import { StudentPortalTopBar, StudentPortalSection } from './StudentPortalTopBar';
import { StudentPortalHome } from './StudentPortalHome';
import { StudentPortalClassesCard } from './StudentPortalClassesCard';
import { StudentPortalProfile } from './StudentPortalProfile';
import {
  StudentPortalHomeSkeleton,
  StudentPortalClassesSkeleton,
  StudentPortalProfileSkeleton,
} from './StudentPortalSkeletons';
import { ErrorState } from '../../components/feedback/ErrorState';
import { PageDoodles } from '../../components/decor/PageDoodles';
import topBarStyles from './studentPortalTopBar.module.css';

export function parseStudentPortalSection(hash: string): StudentPortalSection {
  const h = (hash || '').toLowerCase();
  if (h === '#student-portal/classes') return 'classes';
  if (h === '#student-portal/profile') return 'profile';
  return 'home';
}

export const StudentPortalPage: React.FC = () => {
  usePageTitle('Student Portal');
  const { user, token, signOut } = useAuth();
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<StudentPortalSection>(() =>
    typeof window === 'undefined' ? 'home' : parseStudentPortalSection(window.location.hash)
  );
  const [scrollToPayments, setScrollToPayments] = useState(false);

  const studentKey = user?.studentId || user?.email || '__student__';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchStudentPortalData(tokenRef.current);
      setData(res);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Unable to load your class information.');
    } finally {
      setLoading(false);
    }
  }, [studentKey]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => setSection(parseStudentPortalSection(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = (next: StudentPortalSection) => {
    if (next !== 'profile') setScrollToPayments(false);
    setSection(next);
    if (typeof window !== 'undefined') {
      const target = next === 'home' ? '#student-portal' : `#student-portal/${next}`;
      if (window.location.hash !== target) window.location.hash = target;
    }
  };

  const handleViewPaymentHistory = () => {
    setScrollToPayments(true);
    handleNavigate('profile');
  };

  return (
    <div className={topBarStyles.shell}>
      <StudentPortalTopBar
        activeSection={section}
        onNavigate={handleNavigate}
        onSignOut={signOut}
      />

      <main className={topBarStyles.mainArea}>
        <PageDoodles recheckKey={`${section}:${loading}`} />
        <div className={topBarStyles.content}>
          {loading && section === 'home' && <StudentPortalHomeSkeleton />}
          {loading && section === 'classes' && <StudentPortalClassesSkeleton />}
          {loading && section === 'profile' && <StudentPortalProfileSkeleton />}
          {error && !loading && <ErrorState message={error} onRetry={() => void load()} />}

          {!loading && !error && data && (
            <>
              {section === 'home' && (
                <StudentPortalHome
                  data={data}
                  onViewAllClasses={() => handleNavigate('classes')}
                  onViewPaymentHistory={handleViewPaymentHistory}
                />
              )}
              {section === 'classes' && (
                <StudentPortalClassesCard
                  upcomingClasses={data.upcomingClasses}
                  pastClasses={data.pastClasses}
                  meetingLink={data.student.primary_meeting_link}
                />
              )}
              {section === 'profile' && (
                <StudentPortalProfile
                  data={data}
                  scrollToPayments={scrollToPayments}
                  onScrolledToPayments={() => setScrollToPayments(false)}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
};

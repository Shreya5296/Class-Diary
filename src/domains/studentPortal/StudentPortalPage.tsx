import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { fetchStudentPortalData } from './studentPortalApi';
import { StudentPortalData } from './studentPortalTypes';
import { StudentPortalClassesCard } from './StudentPortalClassesCard';
import { StudentChangePasswordCard } from './StudentChangePasswordCard';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { Button } from '../../components/buttons/Button';
import { ErrorState } from '../../components/feedback/ErrorState';
import { DashboardSkeleton } from '../../components/feedback/Skeleton';
import { PageDoodles } from '../../components/decor/PageDoodles';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatDate } from '../../lib/dateFormat';
import { formatStudentSubjects } from '../students/studentSubjectFormat';
import styles from './studentPortal.module.css';

export const StudentPortalPage: React.FC = () => {
  usePageTitle('Student Portal');
  const { user, token, signOut } = useAuth();
  const [data, setData] = useState<StudentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  const primaryBalance = data?.balances?.[0];

  return (
    <div className={styles.page}>
      <PageDoodles />
      <div className={styles.shell}>
        <header className={styles.topBar}>
          <div className={styles.brandGroup}>
            <img src="/icons/icon-320.png" alt="Class Diary" className={styles.brandLogo} />
            <div>
              <h1 className={styles.brandTitle}>Class Diary — Student Portal</h1>
              <div className={styles.brandSub}>{studentName}</div>
            </div>
          </div>
          <div className={styles.userActions}>
            {studentId && <span className={styles.idPill}>{studentId}</span>}
            <Button variant="outline" size="sm" onClick={signOut}>
              Sign Out
            </Button>
          </div>
        </header>

        {loading && <DashboardSkeleton />}
        {error && !loading && <ErrorState message={error} onRetry={() => void load()} />}

        {!loading && !error && data && (
          <>
            <div className={styles.grid}>
              <section className={styles.card} aria-label="Student Details">
                <h2 className={styles.cardTitle}>My Details</h2>
                <div className={styles.row}><span className={styles.label}>Name</span><span className={styles.strong}>{data.student.student_name}</span></div>
                <div className={styles.row}><span className={styles.label}>Subject</span><span className={styles.strong}>{formatStudentSubjects(data.student.subject) || '—'}</span></div>
                <div className={styles.row}><span className={styles.label}>Status</span><span className={styles.strong}>{data.student.status}</span></div>
                <div className={styles.row}>
                  <span className={styles.label}>Meeting Link</span>
                  {data.student.primary_meeting_link
                    ? <MeetingLinkButton url={data.student.primary_meeting_link} compact />
                    : <span className={styles.label}>Not configured</span>}
                </div>
              </section>

              <section className={styles.card} aria-label="Package Summary">
                <h2 className={styles.cardTitle}>Package &amp; Classes</h2>
                <div className={styles.row}><span className={styles.label}>Plan</span><span className={styles.strong}>{data.summary.plan_type || '—'}</span></div>
                <div className={styles.row}><span className={styles.label}>Classes Consumed</span><span className={styles.strong}>{data.summary.total_consumed} of {data.summary.total_purchased}</span></div>
                <div className={styles.row}>
                  <span className={styles.label}>Classes Remaining</span>
                  <span className={data.summary.classes_remaining > 0 ? styles.okText : styles.warnText}>{data.summary.classes_remaining}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Package Start</span>
                  <span className={styles.strong}>{data.summary.package_start_date ? formatDate(data.summary.package_start_date) : '—'}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Package End</span>
                  <span className={styles.strong}>{data.summary.package_end_date ? formatDate(data.summary.package_end_date) : '—'}</span>
                </div>
              </section>

              <section className={styles.card} aria-label="Payments and Balance">
                <h2 className={styles.cardTitle}>Payments &amp; Balance</h2>
                {primaryBalance ? (
                  <>
                    <div className={styles.row}><span className={styles.label}>Total Paid</span><span className={styles.okText}>{formatCurrency(primaryBalance.totalPaid, true, primaryBalance.currency)}</span></div>
                    <div className={styles.row}>
                      <span className={styles.label}>Outstanding Balance</span>
                      <span className={primaryBalance.outstanding > 0 ? styles.warnText : styles.okText}>{formatCurrency(primaryBalance.outstanding, true, primaryBalance.currency)}</span>
                    </div>
                  </>
                ) : (
                  <div className={styles.label}>No balance records yet.</div>
                )}
                {data.payments.length > 0 && (
                  <div className={styles.list}>
                    {data.payments.map((p) => (
                      <div key={p.payment_id} className={styles.listItem}>
                        <span className={styles.label}>{p.payment_date ? formatDate(p.payment_date) : '—'}</span>
                        <span className={styles.strong}>{formatCurrency(p.amount, true, p.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <StudentPortalClassesCard upcomingClasses={data.upcomingClasses} pastClasses={data.pastClasses} />
            <StudentChangePasswordCard />
          </>
        )}
      </div>
    </div>
  );
};

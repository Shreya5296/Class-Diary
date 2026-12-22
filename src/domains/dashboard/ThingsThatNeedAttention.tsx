import React, { useState } from 'react';
import styles from './thingsThatNeedAttention.module.css';
import { NavSection } from '../../layout/Sidebar';
import { AttentionAlert, AttentionCategory } from './attentionAlertTypes';
import { AttentionSummaryChips } from './AttentionSummaryChips';
import { AttentionLoading, AttentionZeroState } from './AttentionStates';
import { Button } from '../../components/buttons/Button';
import { CheckIcon, AlertIcon } from '../../components/icons/ActionIcons';
import { InlineAttendanceAlertRow } from './InlineAttendanceAlertRow';
import { ClassSession } from '../classes/classTypes';
import { setClassesNavigationTarget } from '../classes/classesNavTarget';
import { useAuth } from '../../auth/AuthProvider';

interface ThingsThatNeedAttentionProps {
  alerts: AttentionAlert[]; onNavigate: (section: NavSection) => void;
  error?: string | null; loading?: boolean; onRefresh?: () => Promise<void>;
  onMakeupCreated?: (session: ClassSession) => void;
}

const CATEGORY_CONFIG: Array<{ key: AttentionCategory; title: string }> = [
  { key: 'renewal', title: 'Student Renewals' },
  { key: 'fee', title: 'Fee Reminders' },
  { key: 'attendance', title: 'Attendance Pending' },
  { key: 'schedule', title: 'Scheduling & Configuration' },
  { key: 'other', title: 'Other Operational Issues' },
];

export const ThingsThatNeedAttention: React.FC<ThingsThatNeedAttentionProps> = ({
  alerts, onNavigate, error, loading = false, onRefresh, onMakeupCreated,
}) => {
  const { token } = useAuth();
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  const criticalCount = alerts.filter((a) => a.urgency === 'critical').length;
  const pendingCount = alerts.filter((a) => a.urgency === 'pending').length;
  const upcomingCount = alerts.filter((a) => a.urgency === 'upcoming').length;

  const renderAlertRow = (alert: AttentionAlert) => {
    if (alert.category === 'attendance' && !alert.isGroupedAttendanceSummary) {
      return (
        <InlineAttendanceAlertRow
          key={alert.id} alert={alert} isExpanded={expandedAlertId === alert.id}
          onToggle={() => setExpandedAlertId(expandedAlertId === alert.id ? null : alert.id)}
          token={token} onRefresh={onRefresh} onMakeupCreated={onMakeupCreated}
        />
      );
    }

    let dotClass = styles.dotPending;
    if (alert.urgency === 'critical') dotClass = styles.dotCritical;
    else if (alert.urgency === 'upcoming') dotClass = styles.dotUpcoming;

    const handleActionClick = () => {
      if (alert.isGroupedAttendanceSummary) {
        setClassesNavigationTarget({ studentId: alert.studentId, tab: 'past' });
      }
      onNavigate(alert.targetSection);
    };

    return (
      <div key={alert.id} className={styles.alertRow}>
        <div className={styles.alertInfo}>
          <span className={dotClass} aria-hidden="true" />
          <div className={styles.alertDetails}>
            <span className={styles.alertStudent}>{alert.studentName}</span>
            <span className={styles.alertReason}>{alert.reason}</span>
            {alert.formattedDateRange && (
              <span className={styles.alertDateRange}>
                {alert.formattedDateRange}
              </span>
            )}
          </div>
        </div>
        <Button
          variant={alert.severity === 'danger' ? 'primary' : 'secondary'}
          size="sm"
          onClick={handleActionClick}
        >
          {alert.actionLabel} →
        </Button>
      </div>
    );
  };

  return (
    <section className={styles.container} aria-label="Things That Need Attention" data-glass-card="true" data-card-tint="gold" data-doodle-avoid="true">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>Things That Need Attention</h3>
          {!loading && alerts.length > 0 && <span className={styles.badge}>{alerts.length}</span>}
        </div>
        <div className={styles.headerIcon}>
          {!loading && (alerts.length > 0 ? <AlertIcon size={22} /> : <CheckIcon size={22} />)}
        </div>
      </div>

      {loading ? (
        <AttentionLoading />
      ) : (
        <>
          <AttentionSummaryChips
            criticalCount={criticalCount}
            pendingCount={pendingCount}
            upcomingCount={upcomingCount}
          />

          {error ? (
            <div className={styles.errorBox}>⚠️ Failed to load attention alerts: {error}</div>
          ) : alerts.length === 0 ? (
            <AttentionZeroState />
          ) : (
            <div className={styles.alertList}>
              {CATEGORY_CONFIG.map(({ key, title }) => {
                const groupAlerts = alerts.filter((a) =>
                  key === 'other'
                    ? a.category === 'other' || !CATEGORY_CONFIG.some((c) => c.key === a.category)
                    : a.category === key
                );
                if (groupAlerts.length === 0) return null;
                return (
                  <div key={key} className={styles.categoryGroup}>
                    <div className={styles.categoryHeader}>
                      <span className={styles.categoryName}>{title}</span>
                      <span className={styles.categoryCount}>({groupAlerts.length})</span>
                    </div>
                    <div className={styles.alertList}>
                      {groupAlerts.map(renderAlertRow)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
};

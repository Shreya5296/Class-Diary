import React, { useState } from 'react';
import { StudentPortalClass } from './studentPortalTypes';
import { formatDate } from '../../lib/dateFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import styles from './studentPortal.module.css';

interface StudentPortalClassesCardProps {
  upcomingClasses: StudentPortalClass[];
  pastClasses: StudentPortalClass[];
}

function formatAttendanceLabel(cls: StudentPortalClass): { label: string; clsName: string } {
  const st = String(cls.session_status || '').toUpperCase();
  const att = String(cls.attendance_status || '').toUpperCase();
  if (att === 'ATTENDED' || (st === 'COMPLETED' && att !== 'NOT_ATTENDED')) return { label: 'Attended', clsName: styles.badgeAttended };
  if (att === 'NOT_ATTENDED' || st === 'NO_SHOW' || st === 'ABSENT' || st === 'CANCELLED') return { label: 'Not Attended', clsName: styles.badgeMissed };
  return { label: 'Scheduled', clsName: styles.badgeScheduled };
}

export const StudentPortalClassesCard: React.FC<StudentPortalClassesCardProps> = ({
  upcomingClasses, pastClasses,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const items = tab === 'upcoming' ? upcomingClasses : pastClasses;

  return (
    <section className={styles.card} aria-label="Classes" data-doodle-avoid="true">
      <div className={styles.tabRow} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upcoming'}
          className={`${styles.tabBtn} ${tab === 'upcoming' ? styles.tabBtnActive : ''}`.trim()}
          onClick={() => setTab('upcoming')}
        >
          Upcoming Classes ({upcomingClasses.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'past'}
          className={`${styles.tabBtn} ${tab === 'past' ? styles.tabBtnActive : ''}`.trim()}
          onClick={() => setTab('past')}
        >
          Past Classes ({pastClasses.length})
        </button>
      </div>

      {items.length === 0 ? (
        <div className={styles.label}>
          {tab === 'upcoming' ? 'No upcoming classes scheduled.' : 'No past classes recorded yet.'}
        </div>
      ) : (
        <div className={styles.list}>
          {items.map((cls) => {
            const badge = formatAttendanceLabel(cls);
            const dateLabel = cls.schedule_date ? formatDate(cls.schedule_date) : '—';
            const timeLabel = cls.schedule_time ? formatTimeTo12Hour(cls.schedule_time) : '';
            return (
              <div key={cls.session_id} className={styles.listItem}>
                <div>
                  <div className={styles.strong}>
                    {dateLabel}{timeLabel ? ` · ${timeLabel}` : ''}
                  </div>
                  <div className={styles.label}>
                    {cls.duration_minutes || 60} min
                    {cls.is_makeup ? ' · Make-up class' : ''}
                    {cls.session_notes ? ` · ${cls.session_notes}` : ''}
                  </div>
                </div>
                <span className={`${styles.badge} ${badge.clsName}`}>{badge.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

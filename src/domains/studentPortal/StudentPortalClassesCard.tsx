import React, { useState } from 'react';
import { StudentPortalClass } from './studentPortalTypes';
import { formatDate } from '../../lib/dateFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { Button } from '../../components/buttons/Button';
import { isValidHttpOrHttpsUrl } from '../../lib/urlSafety';
import { getAttendanceDisplayState } from '../classes/attendanceStatus';
import { getSessionStatusStyle } from '../classes/sessionStatusStyles';
import styles from './studentPortal.module.css';

interface StudentPortalClassesCardProps {
  upcomingClasses: StudentPortalClass[];
  pastClasses: StudentPortalClass[];
  meetingLink?: string;
  initialTab?: 'upcoming' | 'past';
  maxRows?: number;
  onViewAll?: () => void;
}

function formatAttendanceLabel(cls: StudentPortalClass): { label: string; clsName: string } {
  const state = getAttendanceDisplayState(cls.session_status, cls.attendance_status);
  if (state === 'ATTENDED') return { label: 'Attended', clsName: styles.badgeAttended };
  if (state === 'NOT_ATTENDED') return { label: 'Not Attended', clsName: styles.badgeMissed };
  return { label: 'Scheduled', clsName: styles.badgeScheduled };
}

export const StudentPortalClassesCard: React.FC<StudentPortalClassesCardProps> = ({
  upcomingClasses, pastClasses, meetingLink, initialTab = 'upcoming', maxRows, onViewAll,
}) => {
  const [tab, setTab] = useState<'upcoming' | 'past'>(initialTab);
  const items = tab === 'upcoming' ? upcomingClasses : pastClasses;
  const visibleItems = maxRows !== undefined ? items.slice(0, maxRows) : items;
  const trimmedUrl = String(meetingLink || '').trim();
  const hasValidLink = Boolean(trimmedUrl) && isValidHttpOrHttpsUrl(trimmedUrl);

  return (
    <section className={styles.card} aria-label="Classes">
      <div className={styles.tabRow} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upcoming'}
          className={`${styles.tabBtn} ${tab === 'upcoming' ? styles.tabBtnActive : ''}`.trim()}
          onClick={() => setTab('upcoming')}
        >
          <span>Upcoming Classes</span>
          <span className={styles.countBadge}>{upcomingClasses.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'past'}
          className={`${styles.tabBtn} ${tab === 'past' ? styles.tabBtnActive : ''}`.trim()}
          onClick={() => setTab('past')}
        >
          <span>Past Classes</span>
          <span className={styles.countBadge}>{pastClasses.length}</span>
        </button>
        {onViewAll && (
          <button type="button" className={styles.viewAllLink} onClick={onViewAll}>
            View all classes
          </button>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div className={styles.label}>
          {tab === 'upcoming' ? 'No upcoming classes scheduled.' : 'No past classes recorded yet.'}
        </div>
      ) : (
        <div className={styles.list}>
          {visibleItems.map((cls) => {
            const badge = formatAttendanceLabel(cls);
            const statusStyle = getSessionStatusStyle(cls.session_status, cls.attendance_status);
            const rowStyle = statusStyle.category !== 'UPCOMING' ? { backgroundColor: statusStyle.rowBg } : undefined;
            const dateLabel = cls.schedule_date ? formatDate(cls.schedule_date) : '—';
            const timeLabel = cls.schedule_time ? formatTimeTo12Hour(cls.schedule_time) : '';
            const subtitleText = tab === 'upcoming'
              ? [cls.topic, cls.is_makeup ? 'Make-up class' : '', cls.session_notes].filter(Boolean).join(' · ')
              : [cls.topic, cls.is_makeup ? 'Make-up class' : ''].filter(Boolean).join(' · ');
            return (
              <div key={cls.session_id} className={styles.listItem} style={rowStyle}>
                <div className={styles.rowMain}>
                  <div className={styles.rowHeaderLine}>
                    <span className={styles.strong}>
                      {dateLabel}{timeLabel ? ` · ${timeLabel}` : ''}
                    </span>
                    {tab === 'past' && cls.session_notes && (
                      <span className={styles.inlineNotes}>{cls.session_notes}</span>
                    )}
                  </div>
                  {subtitleText && <div className={styles.label}>{subtitleText}</div>}
                </div>
                <div className={styles.rowActions}>
                  {tab === 'upcoming' && (
                    hasValidLink ? (
                      <Button variant="primary" size="sm" href={trimmedUrl} target="_blank" rel="noopener noreferrer">
                        Join Class ↗
                      </Button>
                    ) : (
                      <Button variant="primary" size="sm" disabled title="No meeting link">
                        Join Class
                      </Button>
                    )
                  )}
                  <span className={`${styles.badge} ${badge.clsName}`}>{badge.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

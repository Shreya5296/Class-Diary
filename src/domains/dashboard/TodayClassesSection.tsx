import React, { useMemo, useState } from 'react';
import styles from './todayClassesSection.module.css';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { MeetingLink } from '../meeting-links/meetingLinkTypes';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSessionStartTime, getSessionDuration, formatSessionTimeRange, isSessionOnDate, resolveStudentPackage } from '../classes/sessionTimeNormalizer';
import { getAttendanceDisplayState } from '../classes/attendanceStatus';
import { formatSelectedDateDisplay, formatEmptyStateDate } from './scheduleDateNavigation';
import { CalendarIcon } from '../../components/icons/NavIcons';
import { TodayClassActions } from './TodayClassActions';
import { getClassStatusTag, isUpcomingClass, splitDayClasses } from './upcomingClassSplit';

interface TodayClassesSectionProps {
  classes: ClassSession[];
  allClasses?: ClassSession[];
  lastAttendedNotes?: Record<string, string>;
  students?: Student[];
  packages?: Package[];
  meetingLinks?: MeetingLink[];
  activeTz?: string;
  selectedDateKey?: string;
  onSelectDateKey?: (dateKey: string) => void;
  token?: string | null;
  onRefresh?: () => Promise<void>;
}

function deriveLastAttendedNotes(allClasses: ClassSession[], todayKey: string): Record<string, string> {
  const notes: Record<string, string> = {};
  const keys: Record<string, string> = {};
  for (const c of allClasses) {
    if (!c?.student_id) continue;
    const d = String(c.schedule_date || c.class_date || '').slice(0, 10);
    if (!d || d >= todayKey) continue;
    if (getAttendanceDisplayState(c.session_status || c.status, c.attendance_status) !== 'ATTENDED') continue;
    const note = String(c.session_notes || c.notes || '').trim();
    if (!note) continue;
    const k = `${d}__${String(c.schedule_time || c.start_time || '00:00').slice(0, 5)}`;
    if (!keys[c.student_id] || k >= keys[c.student_id]) {
      keys[c.student_id] = k;
      notes[c.student_id] = note;
    }
  }
  return notes;
}

export const TodayClassesSection: React.FC<TodayClassesSectionProps> = ({
  classes, allClasses, lastAttendedNotes, students = [], packages = [], meetingLinks = [], activeTz = 'Asia/Kolkata',
  selectedDateKey: propDateKey, onSelectDateKey, token, onRefresh,
}) => {
  const todayKey = toInputDateFormat(new Date(), activeTz);
  const [localDateKey, setLocalDateKey] = useState<string>(todayKey);
  const currentDateKey = propDateKey || localDateKey;
  const changeDate = (updater: string | ((p: string) => string)) => {
    const nextKey = typeof updater === 'function' ? updater(currentDateKey) : updater;
    if (onSelectDateKey) onSelectDateKey(nextKey);
    else setLocalDateKey(nextKey);
  };

  const resolvedNotes = useMemo(() => {
    if (lastAttendedNotes && Object.keys(lastAttendedNotes).length > 0) return lastAttendedNotes;
    return deriveLastAttendedNotes(allClasses || classes, todayKey);
  }, [lastAttendedNotes, allClasses, classes, todayKey]);

  const getPkg = (id?: string, pkgId?: string) => resolveStudentPackage(packages, id, pkgId);
  const daySessions = classes
    .filter((c) => isSessionOnDate(c, currentDateKey, activeTz))
    .sort((a, b) => getSessionStartTime(a, activeTz).localeCompare(getSessionStartTime(b, activeTz)));

  const getMeetingUrl = (id?: string, url?: string) => {
    if (url) return url;
    const l = meetingLinks.find((link) => link.student_id === id);
    return l?.meeting_link_1 || l?.meeting_link_2 || '';
  };

  const getSubject = (c: ClassSession) => students.find((s) => s.student_id === c.student_id)?.subject || c.topic || c.class_title || 'General';
  const isEligible = (c?: ClassSession) => isUpcomingClass(c) && Boolean(getMeetingUrl(c?.student_id, c?.meeting_url));
  const getLastNote = (sid?: string) => (sid ? (resolvedNotes[sid] || '') : '');

  const { nextClass: imminent, otherClasses: others } = splitDayClasses(daySessions);
  const imminentPkg = imminent ? getPkg(imminent.student_id, imminent.package_id) : undefined;
  const imminentNote = imminent ? getLastNote(imminent.student_id) : '';

  return (
    <div className={styles.sectionCard} data-glass-card="true" data-card-tint="sky">
      <div className={styles.sectionHeader}>
        <h3 className={styles.title}>Class Schedule</h3>
        <div className={styles.navControls}>
          <span className={styles.selectedDateBadge}>{formatSelectedDateDisplay(currentDateKey)}</span>
          {currentDateKey !== todayKey && (
            <button type="button" className={styles.goToTodayBtn} onClick={() => changeDate(todayKey)}>Go to Today</button>
          )}
        </div>
      </div>

      {daySessions.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIconCircle}><CalendarIcon size={18} /></div>
          <span className={styles.emptyText}>
            {currentDateKey === todayKey ? 'No classes scheduled for today.' : `No classes scheduled for ${formatEmptyStateDate(currentDateKey)}.`}
          </span>
        </div>
      ) : (
        <div className={styles.classesList}>
          {imminent ? (
            <div className={styles.imminentBanner}>
              <div className={styles.rowText}>
                <div className={styles.imminentBadge}>Next Scheduled Class</div>
                <span className={styles.imminentTitle}>{imminent.student_name || imminent.student_id} — {getSubject(imminent)}</span>
                <span className={styles.imminentMeta}>{formatSessionTimeRange(imminent, imminentPkg, activeTz)}</span>
                {imminentNote && <span className={styles.lastClassNote} title={imminentNote}><span className={styles.lastClassNoteLabel}>In last class</span> {imminentNote}</span>}
              </div>
              <TodayClassActions session={imminent} packageDuration={getSessionDuration(imminent, imminentPkg)} joinUrl={getMeetingUrl(imminent.student_id, imminent.meeting_url)} canJoin={isEligible(imminent)} activeTz={activeTz} token={token} onRefresh={onRefresh} />
            </div>
          ) : (
            <div className={styles.noMoreCard}>
              <div className={styles.emptyIconCircle}><CalendarIcon size={16} /></div>
              <span>{currentDateKey === todayKey ? 'No more classes today' : 'No more classes on this day'}</span>
            </div>
          )}

          {others.length > 0 && (
            <div className={styles.otherClassesWrapper}>
              {others.map((c, idx) => {
                const pkg = getPkg(c.student_id, c.package_id);
                const upcoming = isUpcomingClass(c);
                const note = getLastNote(c.student_id);
                const rowClass = upcoming ? styles.otherClassRow : `${styles.otherClassRow} ${styles.otherClassRowMuted}`;
                return (
                  <div key={`${c.session_id || idx}_${c.student_id}`} className={rowClass}>
                    <div className={styles.rowText}>
                      <span className={styles.otherClassName}>{c.student_name || c.student_id} — {getSubject(c)}</span>
                      <span className={styles.otherClassMeta}>{formatSessionTimeRange(c, pkg, activeTz)} • {getClassStatusTag(c)}</span>
                      {note && <span className={styles.lastClassNote} title={note}><span className={styles.lastClassNoteLabel}>In last class</span> {note}</span>}
                    </div>
                    <TodayClassActions session={c} packageDuration={getSessionDuration(c, pkg)} joinUrl={getMeetingUrl(c.student_id, c.meeting_url)} canJoin={isEligible(c)} activeTz={activeTz} token={token} onRefresh={onRefresh} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

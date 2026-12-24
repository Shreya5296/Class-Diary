import React, { useMemo, useState } from 'react';
import styles from './todayClassesSection.module.css';
import mergedStyles from './mergedSchedule.module.css';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { MeetingLink } from '../meeting-links/meetingLinkTypes';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSessionDuration } from '../classes/sessionTimeNormalizer';
import { formatSelectedDateDisplay, formatEmptyStateDate } from './scheduleDateNavigation';
import { CalendarIcon } from '../../components/icons/NavIcons';
import { TodayClassRow } from './TodayClassRow';
import { ExternalScheduleRow } from './ExternalScheduleRow';
import { NowDivider } from './NowDivider';
import { isUpcomingClass } from './upcomingClassSplit';
import { getJoinClassState } from '../classes/joinClassState';
import { deriveLastAttendedNotes } from './lastAttendedNotes';
import { ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { formatLastSyncedLabel, getExternalSyncStatus } from '../externalCalendar/externalCalendarPalette';
import { ExternalEventPopup } from '../calendar/ExternalEventPopup';
import { useNowTick } from '../../hooks/useNowTick';
import { buildMergedScheduleItems, findNowDividerIndex, formatScheduleCountLabel, getNowInfoInTz } from './mergedSchedule';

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
  onMakeupCreated?: (session: ClassSession) => void;
  externalEvents?: ExternalCalendarEvent[];
  externalStale?: boolean;
  externalLastSyncedAt?: string | null;
  externalError?: string | null;
}

export const TodayClassesSection: React.FC<TodayClassesSectionProps> = ({
  classes, allClasses, lastAttendedNotes, students = [], packages = [], meetingLinks = [], activeTz = 'Asia/Kolkata',
  selectedDateKey: propDateKey, onSelectDateKey, token, onRefresh, onMakeupCreated,
  externalEvents = [], externalStale = false, externalLastSyncedAt = null, externalError = null,
}) => {
  const todayKey = toInputDateFormat(new Date(), activeTz);
  const [localDateKey, setLocalDateKey] = useState<string>(todayKey);
  const [selectedExternal, setSelectedExternal] = useState<ExternalCalendarEvent | null>(null);
  const currentDateKey = propDateKey || localDateKey;
  const isToday = currentDateKey === todayKey;
  const nowMs = useNowTick(isToday, 60000);
  const changeDate = (nextKey: string) => (onSelectDateKey ? onSelectDateKey(nextKey) : setLocalDateKey(nextKey));

  const resolvedNotes = useMemo(() => {
    if (allClasses && allClasses.length > 0) return deriveLastAttendedNotes(allClasses, todayKey, activeTz);
    if (lastAttendedNotes && Object.keys(lastAttendedNotes).length > 0) return lastAttendedNotes;
    return deriveLastAttendedNotes(classes, todayKey, activeTz);
  }, [lastAttendedNotes, allClasses, classes, todayKey, activeTz]);

  const mergedItems = useMemo(
    () => buildMergedScheduleItems({ sessions: classes, externalEvents, packages, currentDateKey, activeTz }),
    [classes, externalEvents, packages, currentDateKey, activeTz]
  );
  const nowInfo = useMemo(() => getNowInfoInTz(nowMs, activeTz), [nowMs, activeTz]);
  const nowDividerIndex = isToday ? findNowDividerIndex(mergedItems, nowInfo.minutes) : null;
  const extStatus = getExternalSyncStatus({
    stale: externalStale, error: externalError, lastSyncedAt: externalLastSyncedAt, nowMs,
    errorLabel: 'Could not load external classes',
  });
  const hasExtError = extStatus.kind === 'error';
  const showExtNote = hasExtError || extStatus.kind === 'stale';
  const isStaleButUsable = extStatus.kind === 'stale' || (hasExtError && externalEvents.length > 0);
  const extItems = mergedItems.filter((item): item is Extract<typeof item, { kind: 'external' }> => item.kind === 'external');
  const extNames = Array.from(new Set(extItems.map((i) => (i.event.calendar_name || 'Bambinos').trim()).filter(Boolean)));
  const extLabel = extNames.length === 1 ? extNames[0] : 'Bambinos';

  const getMeetingUrl = (id?: string, url?: string) => url || meetingLinks.find((l) => l.student_id === id)?.meeting_link_1 || meetingLinks.find((l) => l.student_id === id)?.meeting_link_2 || '';
  const getSubject = (c: ClassSession) => students.find((s) => s.student_id === c.student_id)?.subject || c.topic || c.class_title || 'General';
  const isEligible = (c: ClassSession) => getJoinClassState({ session: c, joinUrl: getMeetingUrl(c.student_id, c.meeting_url), timeZone: activeTz }).canJoin;
  const getLastNote = (sid?: string) => (sid ? (resolvedNotes[sid] || '') : '');
  const headerMeta = `${formatSelectedDateDisplay(currentDateKey)} · ${formatScheduleCountLabel(mergedItems.length, extItems.length, extLabel)}`;

  return (
    <div className={styles.sectionCard} data-glass-card="true" data-card-tint="sky">
      <div className={styles.sectionHeader}>
        <div className={styles.titleStack}>
          <h3 className={styles.title}>Today&apos;s Schedule</h3>
          {showExtNote && (
            <div className={isStaleButUsable ? mergedStyles.externalStaleLine : mergedStyles.externalErrorLine}
              role={isStaleButUsable ? 'status' : 'alert'} data-sync-state={isStaleButUsable ? 'stale' : extStatus.kind}>
              <span>{extStatus.message}</span>
              {hasExtError && externalLastSyncedAt && (
                <span className={mergedStyles.externalSyncTime}> · {formatLastSyncedLabel(externalLastSyncedAt, nowMs)}</span>
              )}
            </div>
          )}
        </div>
        <div className={styles.navControls}>
          <span className={styles.selectedDateBadge}>{headerMeta}</span>
          {!isToday && <button type="button" className={styles.goToTodayBtn} onClick={() => changeDate(todayKey)}>Go to Today</button>}
        </div>
      </div>

      {mergedItems.length > 0 ? (
        <div className={mergedStyles.mergedList} data-testid="merged-schedule-list">
          {mergedItems.map((item, idx) => (
            <React.Fragment key={item.key}>
              {item.kind === 'internal' ? (
                <TodayClassRow
                  session={item.session} startLabel={item.startLabel} endLabel={item.endLabel}
                  muted={!isUpcomingClass(item.session)} subject={getSubject(item.session)}
                  lastNote={getLastNote(item.session.student_id)}
                  packageDuration={getSessionDuration(item.session, item.pkg)}
                  joinUrl={getMeetingUrl(item.session.student_id, item.session.meeting_url)}
                  canJoin={isEligible(item.session)} activeTz={activeTz}
                  token={token} onRefresh={onRefresh} onMakeupCreated={onMakeupCreated}
                />
              ) : (
                <ExternalScheduleRow
                  event={item.event} startLabel={item.startLabel} endLabel={item.endLabel}
                  durationLabel={item.durationLabel} isPast={item.isPast} onSelect={setSelectedExternal}
                />
              )}
              {nowDividerIndex === idx && <NowDivider timeLabel={nowInfo.label12} />}
            </React.Fragment>
          ))}
        </div>
      ) : !hasExtError ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIconCircle}><CalendarIcon size={18} /></div>
          <span className={styles.emptyText}>
            {isToday ? 'No classes scheduled for today.' : `No classes scheduled for ${formatEmptyStateDate(currentDateKey)}.`}
          </span>
        </div>
      ) : null}

      <ExternalEventPopup event={selectedExternal} onClose={() => setSelectedExternal(null)} />
    </div>
  );
};

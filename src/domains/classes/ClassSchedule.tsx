import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { ClassSession } from './classTypes';
import { DataTable } from '../../components/tables/DataTable';
import { ClassScheduleSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState } from '../../components/feedback/EmptyState';
import { useClassScheduleData, SharedScheduleData } from './useClassScheduleData';
import { toInputDateFormat } from '../../lib/dateFormat';
import { buildClassScheduleColumns } from './classScheduleColumns';
import { getSessionStatusStyle, isFinishedSessionStatus } from './sessionStatusStyles';
import { EditSessionNotesModal } from './EditSessionNotesModal';
import { splitAndSortSessions } from './classSorting';
import { executeClassStatusUpdate, getSessionSelectionKey } from './pastClassSelection';
import { filterPastClasses, getPastMonthOptions } from './pastClassFilters';
import { usePastClassBatchSelection } from './usePastClassBatchSelection';
import { PastClassesBatchBar } from './PastClassesBatchBar';
import { ClassScheduleTabBar } from './ClassScheduleTabBar';
import { MakeupConfirmationHost } from './MakeupConfirmationHost';
import { useMakeupReschedule } from './useMakeupReschedule';
import { resolveReplacementSession } from './makeupConfirmation';
import { ClassScheduleMobileList } from './ClassScheduleMobileList';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useNowTick } from '../../hooks/useNowTick';
import { useAttendanceSave } from './useAttendanceSave';
import { AttendanceStatus } from './classTypes';
import styles from './classSchedule.module.css';

interface ClassScheduleProps {
  studentId?: string; initialTab?: 'upcoming' | 'past'; onRefreshTrigger?: number; toolbarRight?: React.ReactNode; sharedData?: SharedScheduleData; hideStudentColumn?: boolean;
}

export const ClassSchedule: React.FC<ClassScheduleProps> = ({ studentId, initialTab, toolbarRight, sharedData, hideStudentColumn = false }) => {
  const { token } = useAuth();
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>(initialTab || 'upcoming');
  const [pastPage, setPastPage] = useState(1);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [notesSession, setNotesSession] = useState<ClassSession | null>(null);
  const [cancelWarning, setCancelWarning] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const {
    sessions, serverTotalPast, hasFullHistory, loadingMore, loadAllClasses, loading, refetch, patchSessionNotes, patchSessionsById, applyCancelUpdate, applyAttendanceUpdate, applyBatchSessionsUpdate, getStudentConsumedClasses, getStudentBookingSummary, getStudentMeetingLink,
  } = useClassScheduleData(studentId, token, activeTab, sharedData);
  const activeTz = 'Asia/Kolkata';
  const todayKey = toInputDateFormat(new Date(), activeTz);
  const nowMs = useNowTick(true, 10000);
  const { upcoming, past, invalid } = useMemo(() => splitAndSortSessions(sessions, nowMs, activeTz), [sessions, nowMs, activeTz]);
  const monthOptions = useMemo(() => getPastMonthOptions(past, activeTz), [past, activeTz]);
  useEffect(() => { setPastPage(1); }, [studentId, selectedMonth]);
  useEffect(() => { if (selectedMonth && !monthOptions.some((o) => o.value === selectedMonth)) setSelectedMonth(''); }, [selectedMonth, monthOptions]);

  const filteredPast = useMemo(() => filterPastClasses(past, { studentId, monthKey: selectedMonth }, activeTz), [past, studentId, selectedMonth, activeTz]);
  const pagedPast = useMemo(() => filteredPast.slice(0, pastPage * 50), [filteredPast, pastPage]);
  const displayedSessions = activeTab === 'upcoming' ? upcoming : pagedPast;
  const tabUpcomingCount = upcoming.length;
  const tabPastCount = (!studentId && !hasFullHistory && typeof serverTotalPast === 'number') ? Math.max(past.length, serverTotalPast) : past.length;
  const effectivePastTotal = (!studentId && !selectedMonth && !hasFullHistory && typeof serverTotalPast === 'number') ? Math.max(filteredPast.length, serverTotalPast) : filteredPast.length;
  const handleLoadMorePast = async () => { if (!hasFullHistory && pagedPast.length + 50 > filteredPast.length) await loadAllClasses(); setPastPage((p) => p + 1); };
  const batch = usePastClassBatchSelection({ displayedPastSessions: pagedPast, nowMs, activeTz, token, patchSessionsById, applyBatchSessionsUpdate, refetch });

  const makeup = useMakeupReschedule(token, refetch);
  const attendanceSave = useAttendanceSave({ token, patchSessionsById, applyAttendanceUpdate, refetch, onMakeupCreated: makeup.showMakeupConfirmation, onWarning: setCancelWarning });
  const handleUpdateStatus = async (sessionId: string, outcome: string, cancellationReason?: string, notes?: string) => {
    setCancelWarning(null); setCancelNotice(null);
    const targetSession = sessions.find((s) => s.session_id === sessionId || s.class_session_id === sessionId);
    if (String(outcome).trim().toUpperCase().startsWith('CANCEL') && cancellationReason) {
      const res = await executeClassStatusUpdate({ sessionId, outcome, cancellationReason, notes, token, patchSessionsById, applyCancelUpdate, applyAttendanceUpdate, refetch });
      const rep = res?.replacementSession ? resolveReplacementSession({ replacement_session: res.replacementSession }, targetSession) : null;
      if (rep) makeup.showMakeupConfirmation(rep);
      else setCancelNotice('Class marked Not Attended. No credit cut.');
      if (res?.warning) setCancelWarning(res.warning);
      return;
    }
    attendanceSave.saveAttendance({ sessionId, session: targetSession, outcome: outcome as AttendanceStatus, notes: notes || '' });
  };

  const batchSel = activeTab === 'past' && batch.selectableCount > 0
    ? { isSelectable: batch.isSelectable, isSelected: batch.isSelected, onToggle: batch.toggleOne, disabled: batch.isBatchSaving }
    : undefined;
  const colArgs = {
    todayKey, nowMs, activeTab, hideStudentColumn, getStudentConsumedClasses, getStudentBookingSummary,
    handleUpdateStatus, isSessionPending: attendanceSave.isPending, getSessionError: attendanceSave.getError, retryModal: attendanceSave.retryModal,
    onEditNotes: (s: ClassSession) => { setNotesSession(s); }, batchSelection: batchSel,
  };
  const columns = buildClassScheduleColumns({ ...colArgs, getStudentMeetingLink });
  const hasFutureUpcoming = activeTab === 'upcoming' && upcoming.some((s) => String(s.schedule_date || s.class_date || s.scheduled_start || '').slice(0, 10) > todayKey);

  const rowStyle = (session: ClassSession) => {
    const s = getSessionStatusStyle(session.session_status || session.status, session.attendance_status);
    return s.rowBg !== 'transparent' ? { backgroundColor: s.rowBg } : undefined;
  };
  const rowClassName = (session: ClassSession) => (isFinishedSessionStatus(session.session_status || session.status, session.attendance_status) ? styles.rowFinished : undefined);

  return (
    <div className={styles.container}>
      <ClassScheduleTabBar activeTab={activeTab} loading={loading} upcomingCount={tabUpcomingCount} pastCount={tabPastCount} hasPastLoaded={past.length > 0} toolbarRight={toolbarRight} monthFilter={{ value: selectedMonth, options: monthOptions, onChange: setSelectedMonth }} onTabChange={setActiveTab} />

      {activeTab === 'past' && !loading && (displayedSessions.length > 0 || Boolean(batch.batchFeedback)) && (
        <PastClassesBatchBar
          selectableCount={batch.selectableCount} selectedCount={batch.selectedCount}
          allPageSelected={batch.allPageSelected} isSubmitting={batch.isBatchSaving}
          feedback={batch.batchFeedback} onToggleSelectAll={batch.toggleAll} onConfirmBatchMark={batch.runBatchMark}
        />
      )}
      {loading && displayedSessions.length === 0 && <ClassScheduleSkeleton />}

      {hasFutureUpcoming && !loading && (
        <p className={styles.upcomingHint} role="status">Attendance buttons appear on today&apos;s classes when they start.</p>
      )}
      {!loading && invalid.length > 0 && (
        <div className={styles.invalidNotice} role="status">
          ⚠️ {invalid.length} session{invalid.length > 1 ? 's have' : ' has'} invalid or missing scheduled dates and {invalid.length > 1 ? 'are' : 'is'} excluded from the schedule view.
        </div>
      )}

      {!loading && displayedSessions.length === 0 && (
        <EmptyState
          title={activeTab === 'upcoming' ? 'No upcoming classes' : 'No past classes'}
          description={activeTab === 'upcoming' ? 'No classes scheduled for now or in the future.' : (selectedMonth ? 'No past classes found for the selected month.' : 'No past scheduled classes recorded.')}
        />
      )}

      {displayedSessions.length > 0 && (
        <div>
          {isMobile ? <ClassScheduleMobileList sessions={displayedSessions} {...colArgs} /> : (
            <div className={styles.scheduleTable}><DataTable fixedLayout minWidth="960px" columns={columns} data={displayedSessions} keyExtractor={(c, idx) => `${getSessionSelectionKey(c) || `${c.student_id}_${c.schedule_date}`}_${idx}`} rowStyle={rowStyle} rowClassName={rowClassName} /></div>
          )}
          {activeTab === 'past' && pagedPast.length < effectivePastTotal && (
            <div className={styles.loadMoreWrap}>
              <button type="button" className={styles.tabButton} disabled={loadingMore} onClick={() => { void handleLoadMorePast(); }}>
                {loadingMore ? 'Loading more past classes…' : `Load more past classes (${effectivePastTotal - pagedPast.length} remaining)`}
              </button>
            </div>
          )}
        </div>
      )}

      {notesSession && (
        <EditSessionNotesModal
          session={notesSession} token={token} isOpen={Boolean(notesSession)}
          onClose={() => setNotesSession(null)}
          onSaved={async (sid, text) => { if (sid !== undefined && text !== undefined) patchSessionNotes?.(sid, text); await refetch(); }}
        />
      )}
      <MakeupConfirmationHost state={makeup} warning={cancelWarning} notice={cancelNotice} onDismissNotice={() => { setCancelWarning(null); setCancelNotice(null); }} />
    </div>
  );
};

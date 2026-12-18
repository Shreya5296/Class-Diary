import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { ClassSession } from './classTypes';
import { DataTable } from '../../components/tables/DataTable';
import { ClassScheduleSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState } from '../../components/feedback/EmptyState';
import { useClassScheduleData } from './useClassScheduleData';
import { toInputDateFormat } from '../../lib/dateFormat';
import { buildClassScheduleColumns } from './classScheduleColumns';
import { buildSessionProgressMap } from './sessionProgressCalculator';
import { getSessionStatusStyle, isFinishedSessionStatus } from './sessionStatusStyles';
import { EditSessionNotesModal } from './EditSessionNotesModal';
import { splitAndSortSessions } from './classSorting';
import { executeClassStatusUpdate, executeRestoreCredit, getSessionSelectionKey } from './pastClassSelection';
import { filterPastClasses, getPastMonthOptions } from './pastClassFilters';
import { usePastClassBatchSelection } from './usePastClassBatchSelection';
import { PastClassesBatchBar } from './PastClassesBatchBar';
import { ClassScheduleTabBar } from './ClassScheduleTabBar';
import { CancelWarningToast } from './CancelWarningToast';
import { ClassScheduleMobileList } from './ClassScheduleMobileList';
import { useIsMobile } from '../../hooks/useIsMobile';
import styles from './classSchedule.module.css';

export interface ClassScheduleProps {
  studentId?: string; initialTab?: 'upcoming' | 'past'; onRefreshTrigger?: number; toolbarRight?: React.ReactNode;
}

export const ClassSchedule: React.FC<ClassScheduleProps> = ({ studentId, initialTab, toolbarRight }) => {
  const { token } = useAuth();
  const isMobile = useIsMobile();
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>(initialTab || 'upcoming');
  const [pastPage, setPastPage] = useState(1);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [notesSession, setNotesSession] = useState<ClassSession | null>(null);
  const [cancelWarning, setCancelWarning] = useState<string | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const {
    sessions, packages, loading, refetch, patchSessionNotes, patchSessionsById, applyCancelUpdate, getStudentConsumedClasses, getStudentBookingSummary, getStudentMeetingLink,
  } = useClassScheduleData(studentId, token, activeTab);

  const activeTz = 'Asia/Kolkata';
  const todayKey = toInputDateFormat(new Date(), activeTz);
  const nowMs = useMemo(() => Date.now(), [sessions]);
  const progressMap = useMemo(() => buildSessionProgressMap(sessions, packages), [sessions, packages]);
  const { upcoming, past, invalid } = useMemo(() => splitAndSortSessions(sessions, nowMs, activeTz), [sessions, nowMs, activeTz]);
  const monthOptions = useMemo(() => getPastMonthOptions(past, activeTz), [past, activeTz]);

  useEffect(() => { setPastPage(1); }, [studentId, selectedMonth]);
  useEffect(() => { if (selectedMonth && !monthOptions.some((o) => o.value === selectedMonth)) setSelectedMonth(''); }, [selectedMonth, monthOptions]);

  const filteredPast = useMemo(() => filterPastClasses(past, { studentId, monthKey: selectedMonth }, activeTz), [past, studentId, selectedMonth, activeTz]);
  const pagedPast = useMemo(() => filteredPast.slice(0, pastPage * 50), [filteredPast, pastPage]);
  const displayedSessions = activeTab === 'upcoming' ? upcoming : pagedPast;
  const getProgress = (s: ClassSession) => progressMap.get(s.session_id) || progressMap.get(`${s.student_id}__${s.schedule_date}__${s.schedule_time}`);
  const batch = usePastClassBatchSelection({ displayedPastSessions: pagedPast, nowMs, activeTz, token, patchSessionsById, refetch });

  const handleUpdateStatus = async (sessionId: string, outcome: string, cancellationReason?: string, notes?: string) => {
    setCancelWarning(null); setCancelNotice(null);
    const res = await executeClassStatusUpdate({ sessionId, outcome, cancellationReason, notes, token, patchSessionsById, applyCancelUpdate, refetch });
    if (outcome === 'CANCELLED') setCancelNotice('Class cancelled. No credit cut.');
    if (res?.warning) setCancelWarning(res.warning);
  };
  const handleRestore = (sessionId: string) => executeRestoreCredit({ sessionId, token, patchSessionsById, refetch });

  const batchSel = activeTab === 'past' && batch.selectableCount > 0
    ? { isSelectable: batch.isSelectable, isSelected: batch.isSelected, onToggle: batch.toggleOne, disabled: batch.isBatchSaving }
    : undefined;
  const colArgs = {
    todayKey, nowMs, activeTab, getStudentConsumedClasses, getStudentBookingSummary,
    getProgress, handleUpdateStatus, handleRestore, onEditNotes: (s: ClassSession) => setNotesSession(s), batchSelection: batchSel,
  };
  const columns = buildClassScheduleColumns({ ...colArgs, getStudentMeetingLink });

  const rowStyle = (session: ClassSession) => {
    const s = getSessionStatusStyle(session.session_status || session.status, session.attendance_status);
    return s.rowBg !== 'transparent' ? { backgroundColor: s.rowBg } : undefined;
  };
  const rowClassName = (session: ClassSession) => (isFinishedSessionStatus(session.session_status || session.status, session.attendance_status) ? styles.rowFinished : undefined);

  return (
    <div className={styles.container}>
      <ClassScheduleTabBar
        activeTab={activeTab} loading={loading} upcomingCount={upcoming.length} pastCount={past.length}
        hasPastLoaded={past.length > 0} toolbarRight={toolbarRight}
        monthFilter={{ value: selectedMonth, options: monthOptions, onChange: setSelectedMonth }}
        onTabChange={setActiveTab}
      />

      {activeTab === 'past' && !loading && (displayedSessions.length > 0 || Boolean(batch.batchFeedback)) && (
        <PastClassesBatchBar
          selectableCount={batch.selectableCount} selectedCount={batch.selectedCount}
          allPageSelected={batch.allPageSelected} isSubmitting={batch.isBatchSaving}
          feedback={batch.batchFeedback} onToggleSelectAll={batch.toggleAll} onConfirmBatchMark={batch.runBatchMark}
        />
      )}
      {loading && displayedSessions.length === 0 && <ClassScheduleSkeleton />}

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
        <>
          {isMobile ? <ClassScheduleMobileList sessions={displayedSessions} {...colArgs} /> : (
            <DataTable fixedLayout minWidth="900px" columns={columns} data={displayedSessions} keyExtractor={(c, idx) => getSessionSelectionKey(c) || `${c.student_id}_${c.schedule_date}_${idx}`} rowStyle={rowStyle} rowClassName={rowClassName} />
          )}
          {activeTab === 'past' && pagedPast.length < filteredPast.length && (
            <div className={styles.loadMoreWrap}>
              <button type="button" className={styles.tabButton} onClick={() => setPastPage((p) => p + 1)}>
                Load more past classes ({filteredPast.length - pagedPast.length} remaining)
              </button>
            </div>
          )}
        </>
      )}

      {notesSession && (
        <EditSessionNotesModal
          session={notesSession} token={token} isOpen={Boolean(notesSession)}
          onClose={() => setNotesSession(null)}
          onSaved={async (sid, text) => { if (sid !== undefined && text !== undefined) patchSessionNotes?.(sid, text); await refetch(); }}
        />
      )}
      <CancelWarningToast warning={cancelWarning} notice={cancelNotice} onDismiss={() => { setCancelWarning(null); setCancelNotice(null); }} />
    </div>
  );
};

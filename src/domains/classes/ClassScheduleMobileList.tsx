import React from 'react';
import { ClassSession } from './classTypes';
import { AttendanceControl } from './AttendanceControl';
import { ClassBalanceCell } from './ClassBalanceCell';
import { Button } from '../../components/buttons/Button';
import { formatSessionTimeRange } from './sessionTimeNormalizer';
import { formatClassDate, formatSessionNotesDisplay, formatSystemNoteDates } from './sessionNotesFormat';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import { getSessionStatusStyle, isFinishedSessionStatus } from './sessionStatusStyles';
import { getSessionSelectionKey } from './pastClassSelection';
import { formatDisplayStudentId } from '../students/studentDisplayId';
import { AttendanceRetryModal } from './useAttendanceSave';
import styles from './classSchedule.module.css';

interface ClassScheduleMobileListProps {
  sessions: ClassSession[];
  activeTab: 'upcoming' | 'past';
  todayKey?: string;
  hideStudentColumn?: boolean;
  getStudentConsumedClasses: (id: string) => { consumed: number; purchased: number };
  getStudentBookingSummary?: (id: string) => CreditBookingSummary;
  handleUpdateStatus: (sessionId: string, outcome: string, cancellationReason?: string, notes?: string) => Promise<void> | void;
  isSessionPending?: (sessionId: string) => boolean;
  getSessionError?: (sessionId: string) => string | null;
  retryModal?: AttendanceRetryModal | null;
  onEditNotes?: (session: ClassSession) => void;
  batchSelection?: {
    isSelectable: (session: ClassSession) => boolean;
    isSelected: (session: ClassSession) => boolean;
    onToggle: (session: ClassSession) => void;
    disabled?: boolean;
  };
}

export const ClassScheduleMobileList: React.FC<ClassScheduleMobileListProps> = ({
  sessions, activeTab, todayKey, hideStudentColumn = false, getStudentConsumedClasses, getStudentBookingSummary,
  handleUpdateStatus, isSessionPending, getSessionError, retryModal, onEditNotes, batchSelection,
}) => (
  <div className={styles.mobileList} data-testid="class-schedule-mobile-list">
    {sessions.map((c, idx) => {
      const status = c.session_status || c.status || 'SCHEDULED';
      const isUnmarked = status === 'SCHEDULED' || status === 'NOT_MARKED';
      const statusStyle = getSessionStatusStyle(status, c.attendance_status);
      const isFinished = isFinishedSessionStatus(status, c.attendance_status);
      const { consumed, purchased } = getStudentConsumedClasses(c.student_id);
      const rawNotesText = String(c.session_notes || c.notes || '').trim();
      const notesText = formatSessionNotesDisplay(rawNotesText, c);
      const reasonText = formatSystemNoteDates(String(c.cancellation_reason || '').trim());
      const displayText = notesText || reasonText || 'No notes';
      const cardBg = statusStyle.rowBg !== 'transparent' ? { backgroundColor: statusStyle.rowBg } : undefined;
      const key = `${getSessionSelectionKey(c) || `${c.student_id}_${c.schedule_date}`}_${idx}`;

      const isFutureDay = Boolean(activeTab === 'upcoming' && todayKey && String(c.schedule_date || c.class_date || c.scheduled_start || '').slice(0, 10) > todayKey);
      const attendanceControl = (
        <AttendanceControl
          status={status}
          creditEffect={c.class_credit_effect || 'PENDING'}
          session={c}
          hideFutureButtons={isFutureDay}
          isPending={isSessionPending?.(c.session_id)}
          rowError={getSessionError?.(c.session_id)}
          retryModal={retryModal?.sessionId === c.session_id ? retryModal : null}
          onUpdateStatus={(outcome, reason, notes) => handleUpdateStatus(c.session_id, outcome, reason, notes)}
        />
      );

      return (
        <article key={key} style={cardBg} className={`${styles.mobileCard} ${isFinished ? styles.rowFinished : ''}`}>
          <div className={styles.mobileCardTop}>
            <div className={styles.mobileCardStudent}>
              {batchSelection?.isSelectable(c) && (
                <input
                  type="checkbox"
                  aria-label={`Select class for ${c.student_name || c.student_id} on ${c.schedule_date || ''}`}
                  checked={batchSelection.isSelected(c)}
                  disabled={batchSelection.disabled}
                  onChange={() => batchSelection.onToggle(c)}
                />
              )}
              {!hideStudentColumn && (
                <span className={styles.colPrimary}>
                  {c.student_name || formatDisplayStudentId(c.student_id)}
                </span>
              )}
            </div>
            <div className={styles.mobileCardWhen}>
              <span className={styles.mobileCardDate}>{formatClassDate(c.schedule_date || c.class_date || c.scheduled_start)}</span>
              <span className={styles.colSub}>{formatSessionTimeRange(c)}</span>
            </div>
          </div>

          <div className={styles.mobileCardMeta}>
            <div className={styles.mobileCardBalance}>
              <div className={styles.mobileBalancePair}>
                <div className={styles.mobileBalanceItem}>
                  <span className={styles.mobileBalanceLabel}>Classes Consumed</span>
                  <ClassBalanceCell
                    consumed={consumed}
                    purchased={purchased}
                    variant={activeTab === 'upcoming' ? 'upcoming' : 'past'}
                    part="consumed"
                  />
                </div>
                <div className={styles.mobileBalanceItem}>
                  <span className={styles.mobileBalanceLabel}>Classes Remaining</span>
                  <ClassBalanceCell
                    consumed={consumed}
                    purchased={purchased}
                    bookingSummary={getStudentBookingSummary ? getStudentBookingSummary(c.student_id) : undefined}
                    variant={activeTab === 'upcoming' ? 'upcoming' : 'past'}
                    part="remaining"
                  />
                </div>
              </div>
            </div>
            <div className={styles.mobileCardStatus}>
              {isUnmarked ? (
                <span className={styles.mobileStatusBadge}>{statusStyle.label}</span>
              ) : (
                attendanceControl
              )}
            </div>
          </div>

          <div className={styles.mobileCardNotes}>
            <span className={notesText ? styles.colNotesText : styles.colNotesMuted} title={notesText || reasonText || 'No session notes'}>{displayText}</span>
            {onEditNotes && (
              <Button variant="ghost" size="sm" type="button" onClick={() => onEditNotes(c)} aria-label="Edit session notes" title="Edit session notes">✎ Edit</Button>
            )}
          </div>

          {isUnmarked && !isFutureDay && (
            <div className={styles.mobileCardActions}>{attendanceControl}</div>
          )}
        </article>
      );
    })}
  </div>
);

import { ClassSession } from './classTypes';
import { Column } from '../../components/tables/DataTable';
import { AttendanceControl } from './AttendanceControl';
import { Button } from '../../components/buttons/Button';
import { SessionProgress } from './sessionProgressCalculator';
import { formatSessionTimeRange } from './sessionTimeNormalizer';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from './classTableLayout';
import styles from './classSchedule.module.css';

export function formatClassDate(rawDate?: string): string {
  if (!rawDate) return '—';
  try {
    const clean = String(rawDate).trim();
    const d = clean.length === 10 ? new Date(`${clean}T12:00:00Z`) : new Date(clean.replace(/T\s+(\d:)/, 'T0$1'));
    if (isNaN(d.getTime())) return clean;
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  } catch { return String(rawDate); }
}

export function buildClassScheduleColumns(params: {
  todayKey?: string; nowMs?: number;
  activeTab?: 'upcoming' | 'past';
  getStudentConsumedClasses: (id: string) => { consumed: number; purchased: number };
  getStudentMeetingLink?: (id: string) => any;
  getProgress?: (session: ClassSession) => SessionProgress | undefined;
  handleUpdateStatus: (sessionId: string, outcome: string, cancellationReason?: string, notes?: string) => Promise<void>;
  handleRestore: (sessionId: string) => Promise<void>;
  onEditNotes?: (session: ClassSession) => void;
  batchSelection?: {
    isSelectable: (session: ClassSession) => boolean;
    isSelected: (session: ClassSession) => boolean;
    onToggle: (session: ClassSession) => void;
    disabled?: boolean;
  };
}): Column<ClassSession>[] {
  const { activeTab, getStudentConsumedClasses, getProgress, handleUpdateStatus, handleRestore, onEditNotes, batchSelection } = params;
  const withSelect = Boolean(batchSelection);
  const showBalanceRatio = activeTab !== 'upcoming';

  const baseColumns: Column<ClassSession>[] = [
    {
      key: 'student', header: CLASS_TABLE_COLUMNS.student.header, width: getClassColumnWidth('student', withSelect),
      render: (c) => (
        <div>
          <span className={styles.colPrimary}>{c.student_name || c.student_id}</span>
          <span className={styles.colSub}>{formatSessionTimeRange(c)}</span>
        </div>
      ),
    },
    {
      key: 'date', header: CLASS_TABLE_COLUMNS.date.header, width: getClassColumnWidth('date', withSelect),
      render: (c) => (
        <span className={styles.colPrimary}>
          {formatClassDate(c.schedule_date || c.class_date || c.scheduled_start)}
        </span>
      ),
    },
    {
      key: 'consumed', header: CLASS_TABLE_COLUMNS.consumed.header, width: getClassColumnWidth('consumed', withSelect),
      render: (c) => {
        const prog = getProgress ? getProgress(c) : undefined;
        const remClass = showBalanceRatio ? styles.colRem : styles.colRemUpcoming;
        if (prog) {
          return (
            <div>
              {showBalanceRatio && <span className={styles.colBalance}>{prog.display}</span>}
              <span className={remClass}>{prog.remainingDisplay}</span>
            </div>
          );
        }
        const { consumed, purchased } = getStudentConsumedClasses(c.student_id);
        const rem = Math.max(0, purchased - consumed);
        return (
          <div>
            {showBalanceRatio && <span className={styles.colBalance}>{consumed} / {purchased || '—'}</span>}
            <span className={remClass}>{purchased ? `${rem} remaining` : 'No package'}</span>
          </div>
        );
      },
    },
    {
      key: 'attendance', header: CLASS_TABLE_COLUMNS.attendance.header, width: getClassColumnWidth('attendance', withSelect),
      render: (c) => (
        <AttendanceControl
          status={c.status}
          creditEffect={c.class_credit_effect || 'PENDING'}
          session={c}
          onUpdateStatus={(outcome, reason, notes) => handleUpdateStatus(c.session_id, outcome, reason, notes)}
          onRestoreCredit={() => handleRestore(c.session_id)}
        />
      ),
    },
    {
      key: 'notes', header: CLASS_TABLE_COLUMNS.notes.header, width: getClassColumnWidth('notes', withSelect),
      render: (c) => {
        const notesText = String(c.session_notes || c.notes || '').trim();
        const reasonText = String(c.cancellation_reason || '').trim();
        const displayText = notesText || reasonText || 'No notes';
        const titleText = notesText && reasonText
          ? `${notesText} (Cancellation reason: ${reasonText})`
          : (notesText || reasonText || 'No session notes');
        const hasNotes = Boolean(notesText);
        return (
          <div className={styles.colNotesRow}>
            <span className={hasNotes ? styles.colNotesText : styles.colNotesMuted} title={titleText}>
              {displayText}
            </span>
            {onEditNotes && (
              <Button variant="ghost" size="sm" type="button" onClick={(e) => { e.stopPropagation(); onEditNotes(c); }} aria-label="Edit session notes">✎</Button>
            )}
          </div>
        );
      },
    },
  ];

  if (!batchSelection) return baseColumns;

  return [
    {
      key: 'select',
      header: '',
      width: CLASS_SELECT_COLUMN_WIDTH,
      render: (c) =>
        batchSelection.isSelectable(c) ? (
          <input
            type="checkbox"
            aria-label={`Select class for ${c.student_name || c.student_id} on ${c.schedule_date || ''}`}
            checked={batchSelection.isSelected(c)}
            disabled={batchSelection.disabled}
            onChange={() => batchSelection.onToggle(c)}
            onClick={(e) => e.stopPropagation()}
          />
        ) : null,
    },
    ...baseColumns,
  ];
}

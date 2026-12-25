import { ClassSession } from './classTypes';
import { Column } from '../../components/tables/DataTable';
import { AttendanceControl } from './AttendanceControl';
import { ClassBalanceCell } from './ClassBalanceCell';
import { Button } from '../../components/buttons/Button';
import { SessionProgress } from './sessionProgressCalculator';
import { formatSessionTimeRange } from './sessionTimeNormalizer';
import { CLASS_TABLE_COLUMNS, CLASS_SELECT_COLUMN_WIDTH, getClassColumnWidth } from './classTableLayout';
import { formatClassDate, formatSessionNotesDisplay, formatSystemNoteDates } from './sessionNotesFormat';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import styles from './classSchedule.module.css';

export { formatClassDate };

export function buildClassScheduleColumns(params: {
  todayKey?: string; nowMs?: number;
  activeTab?: 'upcoming' | 'past';
  hideStudentColumn?: boolean;
  getStudentConsumedClasses: (id: string) => { consumed: number; purchased: number };
  getStudentBookingSummary?: (id: string) => CreditBookingSummary;
  getStudentMeetingLink?: (id: string) => any;
  getProgress?: (session: ClassSession) => SessionProgress | undefined;
  handleUpdateStatus: (sessionId: string, outcome: string, cancellationReason?: string, notes?: string) => Promise<void>;
  onEditNotes?: (session: ClassSession) => void;
  batchSelection?: {
    isSelectable: (session: ClassSession) => boolean;
    isSelected: (session: ClassSession) => boolean;
    onToggle: (session: ClassSession) => void;
    disabled?: boolean;
  };
}): Column<ClassSession>[] {
  const { todayKey, activeTab, hideStudentColumn = false, getStudentConsumedClasses, getStudentBookingSummary, getProgress, handleUpdateStatus, onEditNotes, batchSelection } = params;
  const withSelect = Boolean(batchSelection);
  const isFutureDay = (c: ClassSession) => Boolean(activeTab === 'upcoming' && todayKey && String(c.schedule_date || c.class_date || c.scheduled_start || '').slice(0, 10) > todayKey);

  const studentCol: Column<ClassSession> = {
    key: 'student', header: CLASS_TABLE_COLUMNS.student.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('student', withSelect, activeTab),
    render: (c) => (
      <div>
        <span className={styles.colPrimary} title={c.student_name || c.student_id}>
          {c.student_name || c.student_id}
          {c.is_makeup && <span className={styles.makeupBadge}>Make-up</span>}
        </span>
        <span className={styles.colSub}>{formatSessionTimeRange(c)}</span>
      </div>
    ),
  };

  const baseColumns: Column<ClassSession>[] = [
    ...(hideStudentColumn ? [] : [studentCol]),
    {
      key: 'date', header: CLASS_TABLE_COLUMNS.date.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('date', withSelect, activeTab),
      render: (c) => {
        const formatted = formatClassDate(c.schedule_date || c.class_date || c.scheduled_start);
        return (
          <div>
            <span className={styles.colPrimary} title={formatted}>{formatted}{hideStudentColumn && c.is_makeup && <span className={styles.makeupBadge}>Make-up</span>}</span>
            {hideStudentColumn && <span className={styles.colSub}>{formatSessionTimeRange(c)}</span>}
          </div>
        );
      },
    },
    {
      key: 'classesConsumed', header: CLASS_TABLE_COLUMNS.classesConsumed.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('classesConsumed', withSelect, activeTab),
      render: (c) => {
        const { consumed, purchased } = getStudentConsumedClasses(c.student_id);
        return <ClassBalanceCell progress={getProgress?.(c)} consumed={consumed} purchased={purchased} variant={activeTab === 'upcoming' ? 'upcoming' : 'past'} part="consumed" />;
      },
    },
    {
      key: 'classesRemaining', header: CLASS_TABLE_COLUMNS.classesRemaining.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('classesRemaining', withSelect, activeTab),
      render: (c) => {
        const { consumed, purchased } = getStudentConsumedClasses(c.student_id);
        return <ClassBalanceCell progress={getProgress?.(c)} consumed={consumed} purchased={purchased} bookingSummary={getStudentBookingSummary?.(c.student_id)} variant={activeTab === 'upcoming' ? 'upcoming' : 'past'} part="remaining" />;
      },
    },
    {
      key: 'attendance', header: CLASS_TABLE_COLUMNS.attendance.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('attendance', withSelect, activeTab),
      render: (c) => (
        <AttendanceControl
          status={c.session_status || c.status}
          creditEffect={c.class_credit_effect || 'PENDING'}
          session={c}
          showCancel={false}
          hideFutureButtons={isFutureDay(c)}
          stackButtons={activeTab === 'past'}
          onUpdateStatus={(outcome, reason, notes) => handleUpdateStatus(c.session_id, outcome, reason, notes)}
        />
      ),
    },
    {
      key: 'notes', header: CLASS_TABLE_COLUMNS.notes.header, headerClassName: styles.headerNoWrap, width: getClassColumnWidth('notes', withSelect, activeTab),
      render: (c) => {
        const rawNotesText = String(c.session_notes || c.notes || '').trim();
        const notesText = formatSessionNotesDisplay(rawNotesText, c);
        const reasonText = formatSystemNoteDates(String(c.cancellation_reason || '').trim());
        const displayText = notesText || reasonText || 'No notes';
        const titleText = notesText && reasonText
          ? `${notesText} (Reason: ${reasonText})`
          : (notesText || reasonText || 'No session notes');
        const hasNotes = Boolean(notesText);
        return (
          <div className={styles.colNotesRow}>
            <span className={hasNotes ? styles.colNotesText : styles.colNotesMuted} title={titleText}>
              {displayText}
            </span>
            {onEditNotes && (
              <Button variant="ghost" size="sm" type="button" onClick={(e) => { e.stopPropagation(); onEditNotes(c); }} aria-label="Edit session notes" title="Edit session notes">✎ Edit</Button>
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

import React from 'react';
import { Student } from './studentTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { Package } from '../packages/packageTypes';
import { StudentFinancialInfo } from './useStudentAggregates';
import { formatClassBalance, formatMakeupNeededLabel } from './classBalanceFormatter';
import { formatStudentSubjects } from './studentSubjectFormat';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import { formatScheduleLines } from './scheduleFormatter';
import { StudentCell } from './StudentCell';
import { StudentExpandedDetails } from './StudentExpandedDetails';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { STUDENT_TABLE_GRID_TEMPLATE } from './studentTableLayout';
import rowStyles from './studentRow.module.css';
import pageStyles from './studentsPage.module.css';

interface StudentRowProps {
  student: Student;
  isExpanded: boolean;
  isActive?: boolean;
  onToggleExpand: (studentId: string) => void;
  onSelectStudent: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onRenewStudent?: (student: Student) => void;
  onSetPassword?: (student: Student) => void;
  schedule: WeeklyScheduleEntry[];
  balance: { totalPurchased: number; totalConsumed: number; packages: Package[] };
  bookingSummary?: CreditBookingSummary;
  financials: StudentFinancialInfo;
  meetingLink?: any;
}

export const StudentRow: React.FC<StudentRowProps> = ({
  student, isExpanded, isActive, onToggleExpand, onSelectStudent,
  onEditStudent, onRenewStudent, onSetPassword, schedule, balance, bookingSummary, financials, meetingLink,
}) => {
  const scheduleLines = formatScheduleLines(schedule);
  const scheduleTooltip = scheduleLines.join('\n') || 'No configured schedule';
  const classBalanceText = formatClassBalance(balance.totalConsumed, balance.totalPurchased);
  const remainingCount = Math.max(0, (balance.totalPurchased || 0) - (balance.totalConsumed || 0));
  const makeupNeededLabel = formatMakeupNeededLabel(bookingSummary?.unbookedNoShowCredits);
  const statusUpper = (student.status || '').trim().toUpperCase();
  const effectiveActive = isActive !== undefined ? isActive : statusUpper === 'ACTIVE';
  const dataStatus = statusUpper === 'HOLD' || statusUpper === 'PAUSED' ? 'hold' : (effectiveActive ? 'active' : 'inactive');
  const primaryLink = (student.primary_meeting_link || meetingLink?.meeting_link_1 || meetingLink?.meeting_url || '').trim();
  const rowClass = `${rowStyles.row} ${isExpanded ? rowStyles.rowExpanded : ''}`.trim();
  const subjectsText = formatStudentSubjects(student.subject);

  return (
    <>
      <tr
        onClick={() => onToggleExpand(student.student_id)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand(student.student_id);
          }
        }}
        tabIndex={0}
        className={`${rowClass} ${pageStyles.headerRow}`}
        style={{ gridTemplateColumns: STUDENT_TABLE_GRID_TEMPLATE }}
        data-status={dataStatus}
        aria-expanded={isExpanded}
      >
        <td className={pageStyles.headerCell}>
          <StudentCell student={student} onSelect={onSelectStudent} />
        </td>

        <td className={pageStyles.headerCell}>
          <span title={subjectsText} className={`${pageStyles.scheduleLine} ${pageStyles.subjectText}`}>
            {subjectsText}
          </span>
        </td>

        <td className={pageStyles.headerCell}>
          {scheduleLines.length > 0 ? (
            <div className={pageStyles.scheduleStack}>
              {scheduleLines.map((line, idx) => (
                <span key={idx} title={line} className={pageStyles.scheduleLine}>
                  {line}
                </span>
              ))}
            </div>
          ) : (
            <span className={pageStyles.mutedItalic} title={scheduleTooltip}>
              No configured schedule
            </span>
          )}
        </td>

        <td className={pageStyles.headerCell}>
          <span
            className={pageStyles.monoBalance}
            title={`${balance.totalConsumed} of ${balance.totalPurchased} classes consumed`}
          >
            {classBalanceText}
          </span>
        </td>

        <td className={pageStyles.headerCell}>
          <div className={pageStyles.scheduleStack}>
            <span
              className={remainingCount > 0 ? pageStyles.remainingOk : pageStyles.remainingZero}
              title={`${remainingCount} of ${balance.totalPurchased} classes remaining`}
            >
              {formatClassBalance(remainingCount, balance.totalPurchased)}
            </span>
            {makeupNeededLabel && (
              <span className={pageStyles.remainingNote} title={makeupNeededLabel}>
                {makeupNeededLabel}
              </span>
            )}
          </div>
        </td>

        <td className={`${pageStyles.headerCell} ${rowStyles.linkAndExpandCell}`}>
          <div className={rowStyles.linkSlot}>
            {primaryLink ? (
              <MeetingLinkButton url={primaryLink} compact />
            ) : (
              <span className={pageStyles.mutedItalic}>No link configured</span>
            )}
          </div>
          <span
            className={`${rowStyles.expandAffordance} ${isExpanded ? rowStyles.expandAffordanceOpen : ''}`.trim()}
            aria-hidden="true"
            title={isExpanded ? 'Collapse details' : 'Expand details'}
          >
            ▾
          </span>
        </td>
      </tr>

      {isExpanded && (
        <tr className={pageStyles.expandedTr}>
          <td colSpan={6} className={pageStyles.expandedTd}>
            <StudentExpandedDetails
              student={student} meetingLink={meetingLink} balance={balance} bookingSummary={bookingSummary}
              financials={financials} schedule={schedule} onEditStudent={onEditStudent}
              onSelectStudent={onSelectStudent} onRenewStudent={onRenewStudent} onSetPassword={onSetPassword}
            />
          </td>
        </tr>
      )}
    </>
  );
};

import React from 'react';
import { Student } from './studentTypes';
import { WeeklyScheduleEntry } from '../classes/scheduleApi';
import { Package } from '../packages/packageTypes';
import { StudentFinancialInfo } from './useStudentAggregates';
import { formatClassBalance, formatRemainingClasses } from './classBalanceFormatter';
import { formatScheduleLines } from './scheduleFormatter';
import { StudentCell } from './StudentCell';
import { StudentExpandedDetails } from './StudentExpandedDetails';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { STUDENT_TABLE_GRID_TEMPLATE } from './studentTableLayout';
import rowStyles from './studentRow.module.css';
import pageStyles from './studentsPage.module.css';

export interface StudentRowProps {
  student: Student;
  isExpanded: boolean;
  isActive?: boolean;
  showStatusPill?: boolean;
  onToggleExpand: (studentId: string) => void;
  onSelectStudent: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onRenewStudent?: (student: Student) => void;
  schedule: WeeklyScheduleEntry[];
  balance: { totalPurchased: number; totalConsumed: number; packages: Package[] };
  financials: StudentFinancialInfo;
  meetingLink?: any;
}

export const StudentRow: React.FC<StudentRowProps> = ({
  student, isExpanded, isActive, showStatusPill = false, onToggleExpand, onSelectStudent,
  onEditStudent, onRenewStudent, schedule, balance, financials, meetingLink,
}) => {
  const scheduleLines = formatScheduleLines(schedule);
  const scheduleTooltip = scheduleLines.join('\n') || 'No configured schedule';
  const classBalanceText = formatClassBalance(balance.totalConsumed, balance.totalPurchased);
  const remainingCount = Math.max(0, (balance.totalPurchased || 0) - (balance.totalConsumed || 0));
  const remainingText = formatRemainingClasses(balance.totalConsumed, balance.totalPurchased);
  const statusUpper = (student.status || '').trim().toUpperCase();
  const effectiveActive = isActive !== undefined ? isActive : statusUpper === 'ACTIVE';
  const dataStatus = statusUpper === 'HOLD' || statusUpper === 'PAUSED' ? 'hold' : (effectiveActive ? 'active' : 'inactive');
  const primaryLink = (student.primary_meeting_link || meetingLink?.meeting_link_1 || meetingLink?.meeting_url || '').trim();
  const rowClass = `${rowStyles.row} ${isExpanded ? rowStyles.rowExpanded : ''}`.trim();
  const rawSubjects = student.subject ? student.subject.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const subjects = rawSubjects.length > 0 ? rawSubjects : ['General'];
  const visibleSubjects = subjects.length > 3 ? subjects.slice(0, 3) : subjects;
  const hiddenCount = subjects.length > 3 ? subjects.length - 3 : 0;

  return (
    <>
      <tr
        onClick={() => onToggleExpand(student.student_id)}
        className={`${rowClass} ${pageStyles.headerRow}`}
        style={{ gridTemplateColumns: STUDENT_TABLE_GRID_TEMPLATE }}
        data-status={dataStatus}
        aria-expanded={isExpanded}
      >
        <td className={pageStyles.headerCell}>
          <StudentCell student={student} onSelect={onSelectStudent} statusBadge={showStatusPill ? dataStatus : undefined} />
        </td>

        <td className={pageStyles.headerCell}>
          <div className={pageStyles.subjectList}>
            {visibleSubjects.map((subj, i) => (
              <span key={i} title={subj} className={pageStyles.subjectPill}>
                {subj}
              </span>
            ))}
            {hiddenCount > 0 && (
              <span title={subjects.join(', ')} className={pageStyles.subjectPill}>
                {`+${hiddenCount}`}
              </span>
            )}
          </div>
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
          <div className={pageStyles.scheduleStack}>
            <span
              className={pageStyles.monoBalance}
              title={`${balance.totalConsumed} of ${balance.totalPurchased} classes consumed (${remainingCount} remaining)`}
            >
              {classBalanceText}
            </span>
            <span className={remainingCount > 0 ? pageStyles.remainingOk : pageStyles.remainingZero}>
              {remainingText}
            </span>
          </div>
        </td>

        <td className={pageStyles.headerCell}>
          {primaryLink ? (
            <MeetingLinkButton url={primaryLink} compact />
          ) : (
            <span className={pageStyles.mutedItalic}>No link configured</span>
          )}
        </td>
      </tr>

      {isExpanded && (
        <tr className={pageStyles.expandedTr}>
          <td colSpan={5} className={pageStyles.expandedTd}>
            <StudentExpandedDetails
              student={student} meetingLink={meetingLink} balance={balance}
              financials={financials} schedule={schedule} onEditStudent={onEditStudent}
              onSelectStudent={onSelectStudent} onRenewStudent={onRenewStudent}
            />
          </td>
        </tr>
      )}
    </>
  );
};

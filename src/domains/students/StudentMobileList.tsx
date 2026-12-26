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
import { Button } from '../../components/buttons/Button';
import pageStyles from './studentsPage.module.css';
import mStyles from './studentMobile.module.css';

interface StudentMobileListProps {
  students: Student[];
  expandedStudentId: string | null;
  onToggleExpand: (studentId: string) => void;
  onSelectStudent: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onRenewStudent?: (student: Student) => void;
  getSchedule: (sid: string) => WeeklyScheduleEntry[];
  getBalance: (sid: string) => { totalPurchased: number; totalConsumed: number; packages: Package[] };
  getBookingSummary?: (sid: string) => CreditBookingSummary | undefined;
  getFinancials: (sid: string) => StudentFinancialInfo;
  isRowActive: (s: Student, bal: { totalPurchased: number; totalConsumed: number }) => boolean;
  isRowHold: (s: Student) => boolean;
}

export const StudentMobileList: React.FC<StudentMobileListProps> = ({
  students, expandedStudentId, onToggleExpand, onSelectStudent, onEditStudent, onRenewStudent,
  getSchedule, getBalance, getBookingSummary, getFinancials, isRowActive, isRowHold,
}) => (
  <div className={mStyles.list} data-testid="students-mobile-list">
    {students.map((student) => {
      const bal = getBalance(student.student_id);
      const schedule = getSchedule(student.student_id);
      const bookingSummary = getBookingSummary?.(student.student_id);
      const scheduleLines = formatScheduleLines(schedule);
      const remaining = Math.max(0, (bal.totalPurchased || 0) - (bal.totalConsumed || 0));
      const makeupNote = formatMakeupNeededLabel(bookingSummary?.unbookedNoShowCredits);
      const primaryLink = (student.primary_meeting_link || '').trim();
      const isHold = isRowHold(student);
      const isAct = isRowActive(student, bal);
      const isExp = expandedStudentId === student.student_id;
      const statusLabel = isHold ? 'On Hold' : isAct ? 'Active' : 'Inactive';
      const statusCls = `${mStyles.statusPill} ${isHold ? mStyles.statusHold : isAct ? mStyles.statusActive : ''}`.trim();

      return (
        <div key={student.student_id} className={mStyles.card}>
          <div className={mStyles.cardHeader}>
            <div className={mStyles.cardIdentity}><StudentCell student={student} onSelect={onSelectStudent} /></div>
            <span className={statusCls}>{statusLabel}</span>
          </div>
          <div className={mStyles.fieldRow}>
            <span className={mStyles.fieldLabel}>Subjects</span>
            <span className={mStyles.fieldValue}>{formatStudentSubjects(student.subject)}</span>
          </div>
          <div className={mStyles.fieldRow}>
            <span className={mStyles.fieldLabel}>Class Schedule</span>
            <span className={mStyles.fieldValue}>{scheduleLines.length > 0 ? scheduleLines.join(' • ') : 'No configured schedule'}</span>
          </div>
          <div className={mStyles.metricsGrid}>
            <div className={mStyles.fieldRow}>
              <span className={mStyles.fieldLabel}>Consumed</span>
              <span className={pageStyles.monoBalance}>{formatClassBalance(bal.totalConsumed, bal.totalPurchased)}</span>
            </div>
            <div className={mStyles.fieldRow}>
              <span className={mStyles.fieldLabel}>Remaining</span>
              <span className={remaining > 0 ? pageStyles.remainingOk : pageStyles.remainingZero}>{formatClassBalance(remaining, bal.totalPurchased)}</span>
              {makeupNote && <span className={pageStyles.remainingNote} title={makeupNote}>{makeupNote}</span>}
            </div>
          </div>
          {primaryLink && (
            <div className={mStyles.linkRow}><MeetingLinkButton url={primaryLink} /></div>
          )}
          <div className={mStyles.actionsRow}>
            <Button variant="ghost" size="sm" type="button" onClick={() => onToggleExpand(student.student_id)}>{isExp ? 'Hide details' : 'Details'}</Button>
            <Button variant="outline" size="sm" type="button" onClick={() => onEditStudent(student)}>Edit</Button>
            {onRenewStudent && <Button variant="primary" size="sm" type="button" onClick={() => onRenewStudent(student)}>Renew</Button>}
          </div>
          {isExp && (
            <StudentExpandedDetails
              student={student} meetingLink={student.primary_meeting_link ? ({ meeting_link_1: student.primary_meeting_link } as any) : undefined} balance={bal}
              bookingSummary={bookingSummary} financials={getFinancials(student.student_id)} schedule={schedule}
              onEditStudent={onEditStudent} onSelectStudent={onSelectStudent} onRenewStudent={onRenewStudent}
            />
          )}
        </div>
      );
    })}
  </div>
);

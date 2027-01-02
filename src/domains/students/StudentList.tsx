import React, { useState, useEffect } from 'react';
import { Student } from './studentTypes';
import { useAuth } from '../../auth/AuthProvider';
import { useStudentAggregates } from './useStudentAggregates';
import { StudentRow } from './StudentRow';
import { StudentMobileList } from './StudentMobileList';
import { useIsMobile } from '../../hooks/useIsMobile';
import { StudentStatusTab, filterStudentsByTab, isStudentActive, isStudentOnHold } from './studentStatusClassifier';
import { EmptyState } from '../../components/feedback/EmptyState';
import { STUDENT_TABLE_COLUMNS, STUDENT_TABLE_GRID_TEMPLATE } from './studentTableLayout';
import styles from '../../components/tables/tables.module.css';
import pageStyles from './studentsPage.module.css';

interface StudentListProps {
  students: Student[];
  onSelectStudent: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onRenewStudent?: (student: Student) => void;
  onSetPassword?: (student: Student) => void;
  activeTab?: StudentStatusTab;
  onTabChange?: (tab: StudentStatusTab) => void;
  onDisplayedCountChange?: (count: number) => void;
  aggregates?: ReturnType<typeof useStudentAggregates>;
}

export const StudentList: React.FC<StudentListProps> = ({
  students,
  onSelectStudent,
  onEditStudent,
  onRenewStudent,
  onSetPassword,
  activeTab: controlledTab,
  onTabChange,
  onDisplayedCountChange,
  aggregates,
}) => {
  const { token } = useAuth();
  const isMobile = useIsMobile();
  const [internalTab, setInternalTab] = useState<StudentStatusTab>('ACTIVE');
  const activeTab = controlledTab ?? internalTab;
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  void setInternalTab;
  void onTabChange;

  const studentIds = students.map((s) => s.student_id);
  const internalAggregates = useStudentAggregates(aggregates ? [] : studentIds, token);
  const {
    getStudentBalance,
    getStudentBookingSummary,
    getStudentLastCompletedDate,
    getStudentSchedule,
    getStudentFinancials,
  } = aggregates || internalAggregates;

  const displayedStudents = filterStudentsByTab(
    students,
    activeTab,
    getStudentBalance,
    getStudentLastCompletedDate
  );

  useEffect(() => {
    onDisplayedCountChange?.(displayedStudents.length);
  }, [displayedStudents.length, onDisplayedCountChange]);

  const handleToggleExpand = (sid: string) => {
    setExpandedStudentId((prev) => (prev === sid ? null : sid));
  };

  if (displayedStudents.length === 0) {
    return (
      <EmptyState
        title={activeTab === 'ACTIVE' ? 'No active students' : activeTab === 'INACTIVE' ? 'No inactive students' : activeTab === 'HOLD' ? 'No students on hold' : 'No students found'}
        description={
          activeTab === 'ACTIVE'
            ? 'No registered students have remaining classes available.'
            : activeTab === 'INACTIVE'
            ? 'No students currently have exhausted or inactive packages.'
            : activeTab === 'HOLD'
            ? 'No students are currently on hold.'
            : 'No records match your search or filters.'
        }
      />
    );
  }

  if (isMobile) {
    return (
      <StudentMobileList
        students={displayedStudents} expandedStudentId={expandedStudentId} onToggleExpand={handleToggleExpand}
        onSelectStudent={onSelectStudent} onEditStudent={onEditStudent} onRenewStudent={onRenewStudent}
        getSchedule={getStudentSchedule} getBalance={getStudentBalance} getBookingSummary={getStudentBookingSummary}
        getFinancials={getStudentFinancials} isRowHold={isStudentOnHold}
        isRowActive={(s, bal) => !isStudentOnHold(s) && isStudentActive(s, { balance: bal })}
      />
    );
  }

  return (
    <div className={styles.tableWrapper}>
      <table className={`${styles.table} ${pageStyles.tableBlock}`}>
        <thead className={pageStyles.tableHead}>
          <tr className={pageStyles.headerRow} style={{ gridTemplateColumns: STUDENT_TABLE_GRID_TEMPLATE }}>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.student.header}</th>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.subject.header}</th>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.schedule.header}</th>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.classesConsumed.header}</th>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.classesRemaining.header}</th>
            <th className={pageStyles.headerCell}>{STUDENT_TABLE_COLUMNS.meetingLink.header}</th>
          </tr>
        </thead>
        <tbody className={pageStyles.tableBody}>
          {displayedStudents.map((student) => {
            const bal = getStudentBalance(student.student_id);
            const isAct = !isStudentOnHold(student) && isStudentActive(student, { balance: bal });
            return (
              <StudentRow
                key={student.student_id}
                student={student}
                isActive={isAct}
                isExpanded={expandedStudentId === student.student_id}
                onToggleExpand={handleToggleExpand}
                onSelectStudent={onSelectStudent}
                onEditStudent={onEditStudent}
                onRenewStudent={onRenewStudent}
                onSetPassword={onSetPassword}
                schedule={getStudentSchedule(student.student_id)}
                balance={bal}
                bookingSummary={getStudentBookingSummary?.(student.student_id)}
                financials={getStudentFinancials(student.student_id)}
                meetingLink={{ meeting_link_1: student.primary_meeting_link }}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

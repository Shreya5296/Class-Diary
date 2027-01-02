import React from 'react';
import styles from './studentExpandedDetails.module.css';
import { Student } from './studentTypes';
import { formatDisplayStudentId } from './studentDisplayId';
import { MeetingLink } from '../meeting-links/meetingLinkTypes';
import { Package } from '../packages/packageTypes';
import { StudentFinancialInfo } from './useStudentAggregates';
import { WeeklyScheduleEntry, cleanTime } from '../classes/scheduleApi';
import { MeetingLinkButton } from '../meeting-links/MeetingLinkButton';
import { Button } from '../../components/buttons/Button';
import { formatCurrency } from '../../lib/currencyFormat';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { computeActivePackageDateRange } from './packageDateRange';
import { formatStudentSubjects } from './studentSubjectFormat';
import { CreditBookingSummary } from '../packages/creditBookingSummary';
import { computeConvertedPackageInr } from '../finances/studentBalanceCalculator';

interface StudentExpandedDetailsProps {
  student: Student;
  meetingLink?: MeetingLink;
  balance: { totalPurchased: number; totalConsumed: number; packages: Package[] };
  bookingSummary?: CreditBookingSummary;
  financials: StudentFinancialInfo;
  schedule?: WeeklyScheduleEntry[];
  onEditStudent: (student: Student) => void;
  onSelectStudent: (student: Student) => void;
  onRenewStudent?: (student: Student) => void;
  onSetPassword?: (student: Student) => void;
}

export const StudentExpandedDetails: React.FC<StudentExpandedDetailsProps> = ({
  student, meetingLink, balance, bookingSummary, financials, schedule = [], onEditStudent, onSelectStudent, onRenewStudent, onSetPassword,
}) => {
  const subjectsText = formatStudentSubjects(student.subject);
  const primaryUrl = student.primary_meeting_link || meetingLink?.meeting_link_1 || meetingLink?.meeting_url || '';
  const remaining = Math.max(0, balance.totalPurchased - balance.totalConsumed);
  const primaryPkg = balance.packages[0];
  const activeDateRange = computeActivePackageDateRange(balance.packages);
  const inrEquiv = financials.currency !== 'INR' && financials.inInr && financials.inInr > 0
    ? formatCurrency(financials.inInr, true, 'INR')
    : null;
  const agreedInrVal = computeConvertedPackageInr(financials.totalInvoiced, financials.currency, financials.totalPaid, financials.inInr);
  const agreedInrEquiv = agreedInrVal && agreedInrVal > 0 ? formatCurrency(agreedInrVal, true, 'INR') : null;
  const outstandingCls = financials.outstanding > 0
    ? (financials.hasOverdueDueDate ? styles.textDanger : styles.textWarning)
    : styles.textSuccess;
  const statusCls = student.status === 'ACTIVE'
    ? styles.statusActive
    : (student.status === 'HOLD' || student.status === 'PAUSED' ? styles.statusHold : styles.statusInactive);

  return (
    <div className={styles.container} onClick={(e) => e.stopPropagation()}>
      <div className={styles.identityBanner}>
        <div className={styles.studentMeta}>
          <span className={styles.studentName}>{student.student_name || student.full_name}</span>
          <span className={styles.idBadge}>{formatDisplayStudentId(student.student_id)}</span>
          <span className={styles.subjectBadge}>{subjectsText}</span>
        </div>
        <span className={statusCls}>{student.status || 'ACTIVE'}</span>
      </div>

      <div className={styles.detailsGrid}>
        <div className={styles.section}>
          <div className={styles.heading}>Parent / Guardian</div>
          <div className={styles.textStrong}>{student.parent_name || '—'}</div>
          <div className={styles.textWrap}>Phone: {student.parent_phone || student.phone || '—'}</div>
          <div className={styles.textWrap}>Email: {student.parent_email || student.email || '—'}</div>
        </div>

        <div className={styles.section}>
          <div className={styles.heading}>Student Contact</div>
          <div className={styles.textWrap}>Email: <strong className={styles.textStrong}>{student.student_email || '—'}</strong></div>
          <div className={styles.textWrap}>Phone: <strong className={styles.textStrong}>{student.student_phone || '—'}</strong></div>
          <div className={styles.textWrap}>Subject: {subjectsText}</div>
          <div className={styles.textWrap}>Password: <strong className={styles.textStrong}>{student.has_password ? 'Set' : 'Not set'}</strong></div>
        </div>

        <div className={styles.section}>
          <div className={styles.heading}>Class Schedule</div>
          {schedule.length > 0 ? (
            <div className={styles.scheduleList}>
              {schedule.map((slot, i) => {
                const day = slot.day_of_week.charAt(0).toUpperCase() + slot.day_of_week.slice(1).toLowerCase();
                const s12 = formatTimeTo12Hour(cleanTime(slot.start_time));
                const e12 = slot.end_time ? formatTimeTo12Hour(cleanTime(slot.end_time)) : '';
                return (
                  <div key={i} className={styles.scheduleRow}>
                    {day} — {e12 ? `${s12}–${e12}` : s12}
                  </div>
                );
              })}
              <div className={styles.textMuted}>
                {schedule.length} recurring {schedule.length === 1 ? 'slot' : 'slots'}/week
              </div>
            </div>
          ) : (
            <div className={styles.textItalic}>No configured schedule</div>
          )}
        </div>

        <div className={styles.section}>
          <div className={styles.heading}>Primary Meeting Link</div>
          <div className={styles.scheduleList}>
            <div>
              {primaryUrl ? <MeetingLinkButton url={primaryUrl} /> : <span className={styles.textItalic}>No link configured</span>}
            </div>
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.heading}>Package Details</div>
          <div className={styles.textStrong}>
            {primaryPkg?.plan_type || primaryPkg?.package_name || 'No active plan'}
            {primaryPkg?.class_duration ? ` (${primaryPkg.class_duration} min)` : ''}
          </div>
          <div className={styles.textWrap}>
            Classes: <strong className={styles.textStrong}>{balance.totalPurchased}</strong> purchased · <strong>{balance.totalConsumed}</strong> consumed ·{' '}
            <strong className={remaining > 0 ? styles.textSuccess : styles.textDanger}>
              {bookingSummary ? bookingSummary.headline : `${remaining} remaining`}
            </strong>
          </div>
          {bookingSummary?.noShowNote && <div className={styles.textMuted}>{bookingSummary.noShowNote}</div>}
          {activeDateRange && <div className={styles.textMuted}>{activeDateRange.formattedRange}</div>}
        </div>

        <div className={styles.section}>
          <div className={styles.heading}>Financial Records</div>
          <div className={styles.textWrap}>Agreed Value ({financials.currency}): <strong className={styles.textStrong}>{formatCurrency(financials.totalInvoiced, true, financials.currency)}</strong>{agreedInrEquiv && (<>{' '}<span className={styles.receivedInrEquiv}>≈ {agreedInrEquiv}</span></>)}</div>
          <div className={`${styles.textWrap} ${styles.receivedTotalRow}`}>Received Total ({financials.currency}): <strong className={styles.textSuccess}>{formatCurrency(financials.totalPaid, true, financials.currency)}</strong>{inrEquiv && (<>{' '}<span className={styles.receivedInrEquiv}>≈ {inrEquiv}</span></>)}</div>
          <div className={styles.textWrap}>Outstanding ({financials.currency}): <strong className={outstandingCls}>{formatCurrency(Math.max(0, financials.outstanding), true, financials.currency)}</strong></div>
          <div className={styles.textWrap}>Status: <strong className={outstandingCls}>{financials.outstanding > 0 ? 'Payment due' : 'Settled'}</strong></div>
          {financials.availableCredit && financials.availableCredit > 0 ? (
            <div className={`${styles.textWrap} ${styles.textCredit}`}>Excess Credit ({financials.currency}): <strong>{formatCurrency(financials.availableCredit, true, financials.currency)}</strong></div>
          ) : null}
        </div>
      </div>

      <div className={styles.actionsRow}>
        <Button variant="secondary" size="sm" onClick={() => onSelectStudent(student)}>View Full Profile</Button>
        <Button variant="outline" size="sm" onClick={() => onEditStudent(student)}>Edit Details</Button>
        {onSetPassword && <Button variant="outline" size="sm" onClick={() => onSetPassword(student)}>Set / Reset Password</Button>}
        {onRenewStudent && <Button variant="primary" size="sm" onClick={() => onRenewStudent(student)}>Renew Package</Button>}
      </div>
    </div>
  );
};

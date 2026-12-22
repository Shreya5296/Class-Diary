import { ClassSession } from '../classes/classTypes';
import { getSessionScheduledTimestamp } from '../classes/classSorting';
import { formatClassCount } from '../../lib/textFormat';

export interface CreditBookingSummary {
  remainingCredits: number;
  bookedCount: number;
  unbookedNoShowCredits: number;
  headline: string;
  noShowNote: string | null;
}

export function getCreditBookingSummary(
  sessions: ClassSession[],
  studentId: string,
  remainingCredits: number,
  nowMs: number = Date.now()
): CreditBookingSummary {
  let bookedCount = 0;
  let noShowCount = 0;

  for (const s of sessions) {
    if (s.student_id !== studentId) continue;
    const sSt = String(s.session_status || s.status || '').trim().toUpperCase();
    const aSt = String(s.attendance_status || '').trim().toUpperCase();
    if (sSt === 'CANCELLED' || aSt === 'CANCELLED' || aSt === 'CANCELLED_LATE') continue;

    const isDeducted =
      s.deduct_class === true ||
      String(s.deduct_class).toUpperCase() === 'TRUE' ||
      s.class_credit_effect === 'CONSUME';

    if (
      !isDeducted &&
      (aSt === 'NO_SHOW' || aSt === 'ABSENT_UNEXCUSED' || aSt === 'ABSENT' || aSt === 'ABSENT_EXCUSED' || aSt === 'EXCUSED')
    ) {
      noShowCount++;
      continue;
    }

    const isMarked =
      aSt === 'PRESENT' ||
      aSt === 'ATTENDED' ||
      aSt === 'NO_SHOW' ||
      aSt.startsWith('ABSENT') ||
      aSt === 'EXCUSED' ||
      sSt === 'COMPLETED';
    if (!isMarked && (sSt === 'SCHEDULED' || sSt === '')) {
      const ts = getSessionScheduledTimestamp(s, 'Asia/Kolkata');
      if (ts === null || ts >= nowMs) {
        bookedCount++;
      }
    }
  }

  const safeRem = Math.max(0, Math.round(remainingCredits || 0));
  const unbookedNoShowCredits =
    safeRem > bookedCount && noShowCount > 0 ? Math.min(noShowCount, safeRem - bookedCount) : 0;

  const creditWord = safeRem === 1 ? 'credit' : 'credits';
  const headline = `${safeRem} ${creditWord} left, ${formatClassCount(bookedCount)} booked`;

  const noShowNote =
    unbookedNoShowCredits > 0
      ? unbookedNoShowCredits === 1
        ? '1 credit from Not Attended, no make-up booked'
        : `${unbookedNoShowCredits} credits from Not Attended, no make-up booked`
      : null;

  return {
    remainingCredits: safeRem,
    bookedCount,
    unbookedNoShowCredits,
    headline,
    noShowNote,
  };
}

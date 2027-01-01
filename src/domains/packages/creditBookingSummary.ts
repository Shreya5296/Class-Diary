import { ClassSession } from '../classes/classTypes';
import { getSessionScheduledTimestamp } from '../classes/classSorting';
import { getSessionDate, getSessionStartTime } from '../classes/sessionTimeNormalizer';
import { formatTimeTo12Hour } from '../../lib/time12Format';
import { formatClassCount } from '../../lib/textFormat';
import { isNotAttendedSession, normalizeAttendanceStatus } from '../classes/attendanceStatus';
import { deduplicateSessions } from '../../context/appDataMerge';

export interface CreditBookingSummary {
  remainingCredits: number;
  bookedCount: number;
  owedMakeupCount?: number;
  bookedMakeupCount?: number;
  pendingMakeupCount?: number;
  unbookedNoShowCredits: number;
  nextMakeupLabel?: string | null;
  headline: string;
  noShowNote: string | null;
}

function isMakeupSession(s: ClassSession): boolean {
  return s.is_makeup === true || String(s.is_makeup || '').trim().toUpperCase() === 'TRUE';
}

function formatMakeupSlotLabel(session: ClassSession, timeZone = 'Asia/Kolkata'): string {
  const dateIso = getSessionDate(session, timeZone);
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
    ? `${dateIso.slice(8, 10)}/${dateIso.slice(5, 7)}`
    : dateIso;
  const rawTime = getSessionStartTime(session, timeZone);
  const timePart = rawTime ? formatTimeTo12Hour(rawTime) : '';
  if (datePart && timePart && timePart !== '—') return `${datePart}, ${timePart}`;
  return datePart || timePart || '';
}

export function getCreditBookingSummary(
  sessions: ClassSession[],
  studentId: string,
  remainingCredits: number,
  nowMs: number = Date.now(),
  pendingMakeupCount: number = 0
): CreditBookingSummary {
  let regularBookedCount = 0;
  let noShowCount = 0;
  const upcomingMakeups: Array<{ session: ClassSession; ts: number }> = [];

  const studentSessions = deduplicateSessions(sessions.filter((s) => s.student_id === studentId));
  for (const s of studentSessions) {
    const sSt = String(s.session_status || s.status || '').trim().toUpperCase();
    const aSt = normalizeAttendanceStatus(s.attendance_status);
    const isDeducted =
      s.deduct_class === true ||
      String(s.deduct_class).toUpperCase() === 'TRUE' ||
      s.class_credit_effect === 'CONSUME';

    if (isNotAttendedSession(sSt, aSt)) {
      const hasCancelReason = Boolean(s.cancellation_reason && String(s.cancellation_reason).trim());
      if (!isDeducted && !hasCancelReason && aSt && aSt !== 'NOT_MARKED' && !aSt.startsWith('CANCEL')) {
        noShowCount++;
      }
      continue;
    }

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
      if (ts === null || ts > nowMs) {
        if (isMakeupSession(s)) {
          upcomingMakeups.push({ session: s, ts: ts ?? Number.MAX_SAFE_INTEGER });
        } else {
          regularBookedCount++;
        }
      }
    }
  }

  upcomingMakeups.sort((a, b) => a.ts - b.ts);
  const bookedMakeupCount = upcomingMakeups.length;
  const bookedCount = regularBookedCount + bookedMakeupCount;

  const safeRem = Math.max(0, Math.round(remainingCredits || 0));
  const owedMakeupCount =
    safeRem > regularBookedCount && noShowCount > 0
      ? Math.min(noShowCount, safeRem - regularBookedCount)
      : 0;
  const safePending = Math.max(0, Math.round(pendingMakeupCount || 0));
  const unbookedFromNoShows = Math.max(0, owedMakeupCount - bookedMakeupCount);
  const unplacedCredits = Math.max(0, safeRem - bookedCount);
  const unbookedNoShowCredits = safePending > 0
    ? Math.max(unbookedFromNoShows, Math.min(safePending, unplacedCredits))
    : unbookedFromNoShows;
  const nextMakeupLabel = bookedMakeupCount > 0
    ? formatMakeupSlotLabel(upcomingMakeups[0].session, 'Asia/Kolkata')
    : null;

  const creditWord = safeRem === 1 ? 'credit' : 'credits';
  const headline = `${safeRem} ${creditWord} left, ${formatClassCount(bookedCount)} booked`;

  let noShowNote: string | null = null;
  if (owedMakeupCount > 0) {
    const prefix = owedMakeupCount === 1
      ? '1 credit from Not Attended'
      : `${owedMakeupCount} credits from Not Attended`;
    if (bookedMakeupCount === 0) {
      noShowNote = `${prefix}, no make-up booked`;
    } else if (bookedMakeupCount === 1) {
      noShowNote = `${prefix}, make-up booked ${nextMakeupLabel}`;
    } else {
      noShowNote = `${prefix}, ${bookedMakeupCount} make-ups booked (next ${nextMakeupLabel})`;
    }
  }
  if (safePending > 0 && unbookedNoShowCredits > 0) {
    const pendingText = unbookedNoShowCredits === 1
      ? '1 make-up class pending to be scheduled'
      : `${unbookedNoShowCredits} make-up classes pending to be scheduled`;
    noShowNote = noShowNote ? `${noShowNote}; ${pendingText}` : pendingText;
  }

  return {
    remainingCredits: safeRem,
    bookedCount,
    owedMakeupCount,
    bookedMakeupCount,
    pendingMakeupCount: safePending,
    unbookedNoShowCredits,
    nextMakeupLabel,
    headline,
    noShowNote,
  };
}

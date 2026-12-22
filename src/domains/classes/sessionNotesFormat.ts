import { ClassSession } from './classTypes';
import { classifyAttendanceOutcome, getAttendanceDisplayState, getAttendanceDisplayLabel } from './attendanceStatus';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';

/**
 * Converts ISO (YYYY-MM-DD) dates inside known code-generated system notes/reasons
 * to DD/MM/YYYY without touching free-text dates typed by the user.
 */
export function formatSystemNoteDates(text: string): string {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(
      /(Extra class provided on )(\d{4}-\d{2}-\d{2})(, this class removed from schedule)/g,
      (_m, pre: string, iso: string, post: string) => `${pre}${formatDateDdMmYyyy(iso)}${post}`
    )
    .replace(
      /(\b(?:Rescheduled to|Moved from|Moved to) )(\d{4}-\d{2}-\d{2})\b/g,
      (_m, pre: string, iso: string) => `${pre}${formatDateDdMmYyyy(iso)}`
    );
}

export function formatClassDate(rawDate?: string): string {
  if (!rawDate) return '—';
  try {
    const clean = String(rawDate).trim();
    const d = clean.length === 10 ? new Date(`${clean}T12:00:00Z`) : new Date(clean.replace(/T\s+(\d:)/, 'T0$1'));
    if (isNaN(d.getTime())) return clean;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return String(rawDate);
  }
}

export function formatSessionNotesDisplay(
  notesText: string,
  session?: Partial<ClassSession> | null
): string {
  const trimmed = String(notesText || '').trim();
  if (!trimmed) return '';

  let out = trimmed;
  if (
    classifyAttendanceOutcome(session?.session_status || session?.status, session?.attendance_status) !== 'CANCELLED' &&
    getAttendanceDisplayState(session?.session_status || session?.status, session?.attendance_status) === 'NOT_ATTENDED' &&
    /^(absent|no[-\s]?show)\b/i.test(out)
  ) {
    out = out.replace(/^(absent|no[-\s]?show)\b/i, getAttendanceDisplayLabel(session?.session_status || session?.status, session?.attendance_status));
  }

  const rawRef = String(session?.schedule_date || session?.class_date || session?.scheduled_start || '').trim();
  const yearMatch = /^(\d{4})/.exec(rawRef);
  const fallbackYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

  out = out.replace(
    /\bmarked on\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/gi,
    (_m, dd: string, mm: string, yy?: string) => {
      const yyyy = !yy ? fallbackYear : (yy.length === 2 ? `20${yy}` : yy);
      return `marked on ${dd.padStart(2, '0')}-${mm.padStart(2, '0')}-${yyyy}`;
    }
  );

  out = formatSystemNoteDates(out);

  return out;
}

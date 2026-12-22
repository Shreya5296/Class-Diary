import { ClassSession } from './classTypes';
import { isUpcomingClass } from '../dashboard/upcomingClassSplit';
import { isValidHttpOrHttpsUrl } from '../../lib/urlSafety';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSessionDate } from './sessionTimeNormalizer';

export type JoinClassMode = 'hidden' | 'enabled' | 'disabled';

export interface JoinClassState {
  mode: JoinClassMode;
  canJoin: boolean;
  label: string;
  title?: string;
}

const DEFAULT_APP_TIMEZONE = 'Asia/Kolkata';

/**
 * Shared Join Class rule (single source of truth across Dashboard, Week, and Day views):
 * - Hidden when the class is finished/marked (!isUpcomingClass).
 * - Hidden when the class is not scheduled for today in the app's local day (IST).
 * - Enabled ("Join Class ↗") when today, upcoming, and a valid http/https meeting URL is present.
 * - Disabled ("Join Class") when today and upcoming without an eligible meeting URL.
 */
export function getJoinClassState(params: {
  session?: Partial<Pick<ClassSession, 'status' | 'session_status' | 'attendance_status' | 'schedule_date' | 'class_date' | 'scheduled_start' | 'start_time'>>;
  joinUrl?: string;
  canJoinOverride?: boolean;
  timeZone?: string;
  todayKey?: string;
  nowMs?: number;
}): JoinClassState {
  const { session, joinUrl, canJoinOverride, timeZone = DEFAULT_APP_TIMEZONE, todayKey, nowMs } = params;
  if (!isUpcomingClass(session as ClassSession | undefined)) {
    return { mode: 'hidden', canJoin: false, label: '' };
  }
  const resolvedTodayKey = todayKey || toInputDateFormat(new Date(nowMs ?? Date.now()), timeZone);
  const sessionDateKey = getSessionDate(session as ClassSession | undefined, timeZone);
  if (!sessionDateKey || sessionDateKey !== resolvedTodayKey) {
    return { mode: 'hidden', canJoin: false, label: '' };
  }
  const trimmedUrl = String(joinUrl || '').trim();
  const hasValidUrl = Boolean(trimmedUrl) && isValidHttpOrHttpsUrl(trimmedUrl);
  const canJoin = canJoinOverride !== undefined ? (canJoinOverride && hasValidUrl) : hasValidUrl;
  if (canJoin) {
    return { mode: 'enabled', canJoin: true, label: 'Join Class ↗' };
  }
  return {
    mode: 'disabled',
    canJoin: false,
    label: 'Join Class',
    title: hasValidUrl ? 'Not open yet' : 'No meeting link',
  };
}

import { ClassSession } from './classTypes';
import { isUpcomingClass } from '../dashboard/upcomingClassSplit';
import { isValidHttpOrHttpsUrl } from '../../lib/urlSafety';

export type JoinClassMode = 'hidden' | 'enabled' | 'disabled';

export interface JoinClassState {
  mode: JoinClassMode;
  canJoin: boolean;
  label: string;
  title?: string;
}

/**
 * Shared Join Class rule (extracted from the dashboard as the single source of truth):
 * - Hidden when the class is finished/marked (!isUpcomingClass).
 * - Enabled ("Join Class ↗") when upcoming and a valid http/https meeting URL is present.
 * - Disabled ("Join Class") when upcoming without an eligible meeting URL.
 */
export function getJoinClassState(params: {
  session?: Pick<ClassSession, 'status' | 'session_status' | 'attendance_status'>;
  joinUrl?: string;
  canJoinOverride?: boolean;
}): JoinClassState {
  const { session, joinUrl, canJoinOverride } = params;
  if (!isUpcomingClass(session as ClassSession | undefined)) {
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

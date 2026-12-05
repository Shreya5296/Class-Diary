import { MOCK_CLASSES } from './mockDataInitial';
import { ApiClientError } from './apiErrors';

export function handleMockMarkAttendedBatch(payload: Record<string, unknown>) {
  const rawIds = payload.session_ids || payload.sessionIds;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    throw new ApiClientError({ code: 'VALIDATION_ERROR', message: 'session_ids array is required' });
  }
  if (rawIds.length > 60) {
    throw new ApiClientError({ code: 'VALIDATION_ERROR', message: 'At most 60 sessions can be marked per batch call' });
  }

  const classesList = MOCK_CLASSES as unknown as Record<string, unknown>[];
  const nowMs = payload.current_time ? new Date(String(payload.current_time)).getTime() : Date.now();
  const seen = new Set<Record<string, unknown>>();
  const results: Array<{ session_id: string; status: 'done' | 'skipped'; reason?: string }> = [];
  let markedCount = 0;
  let skippedCount = 0;

  for (const rawId of rawIds) {
    const sid = String(rawId || '').trim();
    const matches = classesList.filter((c) => c.session_id === sid || c.class_session_id === sid);
    if (matches.length === 0) {
      results.push({ session_id: sid, status: 'skipped', reason: 'not found' });
      skippedCount++;
      continue;
    }
    const live = matches.filter((c) => String(c.session_status || c.status || '').toUpperCase() !== 'CANCELLED' && String(c.attendance_status || '').toUpperCase() !== 'CANCELLED');
    if (live.length === 0) {
      results.push({ session_id: sid, status: 'skipped', reason: 'cancelled' });
      skippedCount++;
      continue;
    }
    if (live.length > 1) {
      results.push({ session_id: sid, status: 'skipped', reason: 'ambiguous' });
      skippedCount++;
      continue;
    }
    const session = live[0];
    const st = String(session.session_status || session.status || '').toUpperCase();
    const att = String(session.attendance_status || '').toUpperCase();
    if (seen.has(session) || st === 'COMPLETED' || (att && att !== 'NOT_MARKED')) {
      results.push({ session_id: sid, status: 'skipped', reason: 'already marked' });
      skippedCount++;
      continue;
    }
    const rawStart = session.scheduled_start || (session.schedule_date ? `${session.schedule_date}T${String(session.schedule_time || '00:00').slice(0, 5)}:00+05:30` : '');
    const startMs = rawStart ? new Date(String(rawStart)).getTime() : NaN;
    if (!isNaN(startMs) && startMs > nowMs) {
      results.push({ session_id: sid, status: 'skipped', reason: 'future' });
      skippedCount++;
      continue;
    }

    seen.add(session);
    session.session_status = 'COMPLETED';
    session.status = 'COMPLETED';
    session.attendance_status = 'PRESENT';
    session.deduct_class = true;
    session.class_credit_effect = 'CONSUME';
    results.push({ session_id: sid, status: 'done' });
    markedCount++;
  }

  return { markedCount, skippedCount, results };
}

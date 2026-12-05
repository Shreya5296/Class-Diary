import { sendApiRequest } from '../../api/apiClient';

export interface MarkAttendedBatchItemResult {
  session_id: string;
  status: 'done' | 'skipped';
  reason?: string;
}

export interface MarkAttendedBatchResponse {
  markedCount: number;
  skippedCount: number;
  results: MarkAttendedBatchItemResult[];
}

export async function markAttendedBatch(
  sessionIds: string[],
  token?: string | null,
  currentTime?: string
): Promise<MarkAttendedBatchResponse> {
  const payload: Record<string, unknown> = { session_ids: sessionIds };
  if (currentTime) payload.current_time = currentTime;
  const response = await sendApiRequest<MarkAttendedBatchResponse>(
    'classes.markAttendedBatch',
    payload,
    { token }
  );
  return response.data || { markedCount: 0, skippedCount: 0, results: [] };
}

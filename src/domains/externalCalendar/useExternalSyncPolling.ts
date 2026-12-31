import { useEffect, useRef } from 'react';
import { fetchExternalCalendarEvents } from './externalCalendarApi';
import type { ExternalCalendarEventsResult } from './externalCalendarTypes';

interface UseExternalSyncPollingParams {
  enabled: boolean;
  from: string;
  to: string;
  token?: string | null;
  onResult: (res: ExternalCalendarEventsResult, range: { from: string; to: string }) => void;
}

const SYNC_POLL_INTERVAL_MS = 60000;

export function useExternalSyncPolling({
  enabled,
  from,
  to,
  token,
  onResult,
}: UseExternalSyncPollingParams): void {
  const inFlightRef = useRef(false);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    if (!enabled || !from || !to || typeof window === 'undefined') return;
    let cancelled = false;

    const refresh = () => {
      if (inFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      inFlightRef.current = true;
      void fetchExternalCalendarEvents(from, to, token)
        .then((res) => {
          if (!cancelled) onResultRef.current(res, { from, to });
        })
        .catch(() => {})
        .finally(() => {
          inFlightRef.current = false;
        });
    };

    const intervalId = window.setInterval(refresh, SYNC_POLL_INTERVAL_MS);
    window.addEventListener('focus', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
    };
  }, [enabled, from, to, token]);
}

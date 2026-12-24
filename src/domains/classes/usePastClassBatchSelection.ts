import { useState, useMemo, useCallback } from 'react';
import { ClassSession } from './classTypes';
import { markAttendedBatch } from './classApi';
import { getSessionSelectionKey, isSessionSelectableForBatch } from './pastClassSelection';
import { refreshAppDataStore } from '../../context/appDataState';

export function usePastClassBatchSelection(params: {
  displayedPastSessions: ClassSession[];
  nowMs: number;
  activeTz: string;
  token?: string | null;
  patchSessionsById?: (sessionIds: string[], updates: Partial<ClassSession>) => void;
  applyBatchSessionsUpdate?: (sessionIds: string[], updates: Partial<ClassSession>) => boolean;
  refetch: (silent?: boolean) => Promise<void>;
}) {
  const { displayedPastSessions, nowMs, activeTz, token, patchSessionsById, applyBatchSessionsUpdate, refetch } = params;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [isBatchSaving, setIsBatchSaving] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const selectableKeys = useMemo(
    () => displayedPastSessions.filter((s) => isSessionSelectableForBatch(s, nowMs, activeTz)).map(getSessionSelectionKey),
    [displayedPastSessions, nowMs, activeTz]
  );

  const selectedKeys = useMemo(
    () => selectableKeys.filter((k) => selectedIds.has(k)),
    [selectableKeys, selectedIds]
  );

  const allPageSelected = selectableKeys.length > 0 && selectedKeys.length === selectableKeys.length;

  const isSelectable = useCallback(
    (s: ClassSession) => isSessionSelectableForBatch(s, nowMs, activeTz),
    [nowMs, activeTz]
  );

  const isSelected = useCallback(
    (s: ClassSession) => selectedIds.has(getSessionSelectionKey(s)),
    [selectedIds]
  );

  const toggleOne = useCallback((s: ClassSession) => {
    const key = getSessionSelectionKey(s);
    if (!key) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) selectableKeys.forEach((k) => next.delete(k));
      else selectableKeys.forEach((k) => next.add(k));
      return next;
    });
  }, [allPageSelected, selectableKeys]);

  const runBatchMark = useCallback(async () => {
    if (selectedKeys.length === 0 || isBatchSaving) return;
    setIsBatchSaving(true);
    setBatchFeedback(null);
    try {
      const doneIds: string[] = [];
      let skipped = 0;
      for (let i = 0; i < selectedKeys.length; i += 60) {
        const chunk = selectedKeys.slice(i, i + 60);
        const res = await markAttendedBatch(chunk, token);
        for (const item of res.results || []) {
          if (item.status === 'done') doneIds.push(item.session_id);
          else skipped++;
        }
      }
      const batchPatch: Partial<ClassSession> = {
        status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT',
        deduct_class: true, class_credit_effect: 'CONSUME',
      };
      if (doneIds.length > 0) {
        patchSessionsById?.(doneIds, batchPatch);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          doneIds.forEach((id) => next.delete(id));
          return next;
        });
      }
      const msg = skipped > 0
        ? `Marked ${doneIds.length} Attended (${skipped} skipped).`
        : `Marked ${doneIds.length} ${doneIds.length === 1 ? 'class' : 'classes'} Attended.`;
      setBatchFeedback({ type: 'success', message: msg });
      const patched = doneIds.length > 0 && Boolean(applyBatchSessionsUpdate?.(doneIds, batchPatch));
      if (!patched) {
        const refreshed = refreshAppDataStore();
        if (!refreshed) void refetch(true);
      }
    } catch (err: unknown) {
      setBatchFeedback({ type: 'error', message: (err as Error)?.message || 'Batch attendance update failed.' });
    } finally {
      setIsBatchSaving(false);
    }
  }, [selectedKeys, isBatchSaving, token, patchSessionsById, applyBatchSessionsUpdate, refetch]);

  return {
    selectableCount: selectableKeys.length,
    selectedCount: selectedKeys.length,
    allPageSelected,
    isBatchSaving,
    batchFeedback,
    isSelectable,
    isSelected,
    toggleOne,
    toggleAll,
    runBatchMark,
  };
}

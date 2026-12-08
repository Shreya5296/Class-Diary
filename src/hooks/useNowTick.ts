import { useState, useEffect } from 'react';

/**
 * Returns the current time, refreshed every `intervalMs` while `active`
 * is true. Used so pre-start attendance buttons flip to enabled the
 * minute a class begins, without a permanent timer running.
 */
export function useNowTick(active: boolean, intervalMs = 60000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!active) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [active, intervalMs]);

  return nowMs;
}

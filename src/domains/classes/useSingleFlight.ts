import { useCallback, useEffect, useRef, useState } from 'react';

export function useSingleFlight() {
  const lockedRef = useRef(false);
  const genRef = useRef(0);
  const mountedRef = useRef(true);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reset = useCallback(() => {
    genRef.current += 1;
    lockedRef.current = false;
    if (mountedRef.current) setLocked(false);
  }, []);

  const run = useCallback((fn: () => unknown): void => {
    if (lockedRef.current) return;
    const gen = ++genRef.current;
    lockedRef.current = true;
    if (mountedRef.current) setLocked(true);
    const result = fn();
    if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
      const release = () => {
        if (genRef.current !== gen) return;
        lockedRef.current = false;
        if (mountedRef.current) setLocked(false);
      };
      (result as PromiseLike<unknown>).then(release, release);
    }
  }, []);

  return { locked, run, reset };
}

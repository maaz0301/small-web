import { useEffect, useRef } from 'react';

/** Returns a function that calls `fn` once, `ms` after the last call. Cleared on unmount. */
export function useDebouncedCallback<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(fn); latest.current = fn;
  useEffect(() => () => clearTimeout(timer.current), []);
  return (...a: A) => { clearTimeout(timer.current); timer.current = setTimeout(() => latest.current(...a), ms); };
}

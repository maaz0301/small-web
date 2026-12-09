import { useEffect } from 'react';

/** Lets the browser shell ask "how far is the current page scrolled?" just before leaving it. */
export function useScrollRegistration(register: (get: (() => number) | null) => void, read: () => number, deps: unknown[] = []) {
  useEffect(() => {
    register(read);
    return () => register(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [register, ...deps]);
}

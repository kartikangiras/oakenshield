import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/* ---------- async data ---------- */

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** Loads data and reloads when deps change. Keeps stale data visible while reloading. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fnRef.current().then(
      d => { if (alive) { setData(d); setError(undefined); setLoading(false); } },
      (e: unknown) => { if (alive) { setError(e instanceof Error ? e : new Error(String(e))); setLoading(false); } },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce(n => n + 1), []);
  return { data, error, loading, reload };
}

/* ---------- hash router ---------- */

/** The page's address after the `#`, split at its slashes: `#/arena/us-large-caps` is `['arena', 'us-large-caps']`. */
const readRoute = (): string[] => window.location.hash.replace(/^#/, '').split('?')[0]!.split('/').filter(Boolean);

let current = readRoute();
const listeners = new Set<() => void>();
window.addEventListener('hashchange', () => {
  current = readRoute();
  listeners.forEach(l => l());
});

export function useRoute(): string[] {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb); },
    () => current,
  );
}

/* ---------- misc ---------- */

export function useLocalStorage<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try { return (localStorage.getItem(key) as T | null) ?? initial; } catch { return initial; }
  });
  const set = useCallback((next: T) => {
    setV(next);
    try { localStorage.setItem(key, next); } catch { /* storage unavailable */ }
  }, [key]);
  return [v, set];
}

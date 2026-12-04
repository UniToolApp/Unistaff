import { useCallback, useEffect, useRef, useState } from "react";

/** Load data with loading / error state; `reload` keeps the old data visible while refreshing. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const run = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    return fn().then(
      (d) => { if (id === seq.current) { setData(d); setError(null); setLoading(false); } return d; },
      (e) => { if (id === seq.current) { setError(e); setLoading(false); } },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void run(); }, [run]);
  return { data, error, loading, reload: run, setData };
}

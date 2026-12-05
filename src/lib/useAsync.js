import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Run an async loader and track { data, loading, error, reload }. Re-runs when
 * any dep changes. Ignores results from a stale run so fast shop-switching
 * never shows the wrong shop's data.
 */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const token = useRef(0);

  const run = useCallback(async () => {
    const mine = ++token.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (mine === token.current) setState({ data, loading: false, error: null });
    } catch (e) {
      if (mine === token.current) setState({ data: null, loading: false, error: e.message || String(e) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  return { ...state, reload: run };
}

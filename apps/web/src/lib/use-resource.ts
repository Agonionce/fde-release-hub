import { useCallback, useEffect, useRef, useState } from 'react';

export interface Resource<T> {
  data: T | undefined;
  error: unknown;
  /** True only while there is no data yet for the current `scopeKey` (show skeletons). */
  loading: boolean;
  /** True while a background refetch runs over existing data (keep content, show a subtle hint). */
  refreshing: boolean;
  reload: () => void;
}

/**
 * Minimal stale-while-revalidate loader for `apiClient` queries.
 *
 * - `deps` re-run the loader (filters, the workspace data revision).
 * - `scopeKey` identifies *what* is loaded (e.g. the business id); when it changes the previous
 *   data is discarded so another business's rows never flash in.
 * - Out-of-order responses are ignored.
 */
export function useResource<T>(
  loader: (() => Promise<T>) | null,
  deps: readonly unknown[],
  scopeKey: string = ''
): Resource<T> {
  const [state, setState] = useState<{ scope: string; data: T | undefined; error: unknown; pending: boolean }>({
    scope: scopeKey,
    data: undefined,
    error: null,
    pending: loader !== null,
  });
  const requestId = useRef(0);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    const current = loaderRef.current;
    if (!current) {
      setState({ scope: scopeKey, data: undefined, error: null, pending: false });
      return;
    }
    const id = ++requestId.current;
    setState((prev) =>
      prev.scope === scopeKey
        ? { ...prev, pending: true }
        : { scope: scopeKey, data: undefined, error: null, pending: true }
    );
    current().then(
      (data) => {
        if (id !== requestId.current) return;
        setState({ scope: scopeKey, data, error: null, pending: false });
      },
      (error: unknown) => {
        if (id !== requestId.current) return;
        setState((prev) => ({ scope: scopeKey, data: prev.scope === scopeKey ? prev.data : undefined, error, pending: false }));
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const scoped = state.scope === scopeKey;
  const data = scoped ? state.data : undefined;

  return {
    data,
    error: scoped ? state.error : null,
    loading: (!scoped || state.pending) && data === undefined,
    refreshing: scoped && state.pending && data !== undefined,
    reload,
  };
}

import type { QueryClient, QueryKey } from "@tanstack/react-query";

interface OptimisticCtx<T> {
  prev: [QueryKey, T[] | undefined][];
}

/**
 * Optimistic mutation handlers for list-shaped query caches. Applies `makeUpdater`
 * to every cached list under `key` immediately (so the UI reflects the change with
 * no round-trip), rolls back on error, and invalidates on settle to reconcile with
 * the server.
 *
 * Spread the result into `useMutation({ mutationFn, ...optimisticList(...) })`.
 * Extra `onSuccess` (e.g. closing a modal) can be added alongside the spread.
 */
export function optimisticList<T, V>(
  qc: QueryClient,
  key: QueryKey,
  makeUpdater: (vars: V) => (list: T[]) => T[],
  alsoInvalidate: QueryKey[] = [],
) {
  return {
    onMutate: async (vars: V): Promise<OptimisticCtx<T>> => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueriesData<T[]>({ queryKey: key });
      const updater = makeUpdater(vars);
      qc.setQueriesData<T[]>({ queryKey: key }, (old) => (old ? updater(old) : old));
      return { prev };
    },
    onError: (_err: unknown, _vars: V, ctx: OptimisticCtx<T> | undefined) => {
      ctx?.prev.forEach(([k, v]) => qc.setQueryData(k, v));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key });
      alsoInvalidate.forEach((k) => qc.invalidateQueries({ queryKey: k }));
    },
  };
}

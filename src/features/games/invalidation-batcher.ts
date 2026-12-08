import { notifyManager, type QueryClient, type QueryKey } from "@tanstack/react-query";

/**
 * One refetch per query key per socket burst.
 *
 * A round ending arrives as several events (`status_changed`, `session:updated`,
 * `game:finished`, ...), and three hooks (arena, games realtime, big game) each
 * reacted on their own timer. `invalidateQueries` cancels and restarts a fetch
 * already in flight, so every player sent 15-20 requests at the same moment.
 * Keys scheduled within the window are deduplicated and invalidated once.
 */

export const INVALIDATION_BATCH_MS = 250;

interface Batch {
  keys: Map<string, QueryKey>;
  timer: ReturnType<typeof setTimeout> | null;
}

const batches = new WeakMap<QueryClient, Batch>();

function batchFor(queryClient: QueryClient): Batch {
  let batch = batches.get(queryClient);
  if (!batch) {
    batch = { keys: new Map(), timer: null };
    batches.set(queryClient, batch);
  }
  return batch;
}

function flush(queryClient: QueryClient): void {
  const batch = batchFor(queryClient);
  if (batch.timer) {
    clearTimeout(batch.timer);
    batch.timer = null;
  }
  const keys = [...batch.keys.values()];
  batch.keys.clear();
  if (keys.length === 0) return;
  // Prefix keys cover their children: drop any key another scheduled key already covers.
  const covered = (key: QueryKey) =>
    keys.some(
      (other) =>
        other !== key &&
        other.length < key.length &&
        other.every((part, i) => JSON.stringify(part) === JSON.stringify(key[i])),
    );
  notifyManager.batch(() => {
    for (const queryKey of keys) {
      if (!covered(queryKey)) void queryClient.invalidateQueries({ queryKey });
    }
  });
}

/**
 * Invalidate `keys` together with everything else scheduled in the next
 * {@link INVALIDATION_BATCH_MS}. `immediate` flushes now (cancellations, user actions).
 */
export function scheduleInvalidation(
  queryClient: QueryClient,
  keys: ReadonlyArray<QueryKey>,
  options?: { immediate?: boolean },
): void {
  const batch = batchFor(queryClient);
  for (const key of keys) batch.keys.set(JSON.stringify(key), key);
  if (options?.immediate) {
    flush(queryClient);
    return;
  }
  if (!batch.timer) {
    batch.timer = setTimeout(() => flush(queryClient), INVALIDATION_BATCH_MS);
  }
}

/** Flush now (tests and unmount paths). */
export function flushInvalidations(queryClient: QueryClient): void {
  flush(queryClient);
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/features/auth/use-auth";
import { getClaimStore, IDLE_CLAIM, type ClaimResolution, type ClaimSnapshot, type ClaimStore } from "./claim-store";

const EMPTY_SNAPSHOT: ClaimSnapshot = new Map();
const noopSubscribe = () => () => {};

/** Subscribe to every card's claim state for a session. */
export function useBingoClaims(sessionId: string | null | undefined): {
  store: ClaimStore | null;
  claims: ClaimSnapshot;
} {
  const { isAuthenticated } = useAuth();
  const store = sessionId ? getClaimStore(sessionId) : null;

  useEffect(() => {
    if (!store) return;
    if (isAuthenticated) {
      store.resumePersisted();
    } else {
      store.pausePendingRechecks();
    }
  }, [store, isAuthenticated]);

  const claims = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSnapshot : () => EMPTY_SNAPSHOT,
    () => EMPTY_SNAPSHOT,
  );
  return { store, claims };
}

/** Run a side effect (toast, sound, confetti) whenever a claim settles. */
export function useClaimResolutions(
  sessionId: string | null | undefined,
  onResolved: (resolution: ClaimResolution) => void,
): void {
  useEffect(() => {
    if (!sessionId) return;
    return getClaimStore(sessionId).onResolved(onResolved);
  }, [sessionId, onResolved]);
}

export { IDLE_CLAIM };

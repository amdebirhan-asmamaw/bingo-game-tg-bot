import { useSyncExternalStore } from "react";

/**
 * Which announcement should show in the top banner. Like mobile, only notices
 * that arrive live (socket) surface as a banner; a normal inbox load does not.
 */
let bannerId: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export const broadcastBannerStore = {
  show(id: string) {
    bannerId = id;
    emit();
  },
  clear(id?: string) {
    if (id && bannerId !== id) return;
    bannerId = null;
    emit();
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBroadcastBannerId(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => bannerId,
    () => null,
  );
}

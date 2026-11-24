"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-context";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { broadcastBannerStore } from "./broadcast-banner-store";
import {
  applyIncomingBroadcast,
  applyRemindedBroadcast,
  applyRemovedBroadcast,
  EMPTY_INBOX,
  normalizeBroadcast,
  readRemovedId,
} from "./notifications.cache";
import { notificationsApi } from "./notifications.api";
import type { BroadcastsInboxResponse } from "./notifications.types";

export const notificationKeys = {
  all: ["notifications"] as const,
  broadcasts: () => [...notificationKeys.all, "broadcasts"] as const,
};

/**
 * Mount once in the app shell: applies broadcast socket events to the inbox cache,
 * surfaces live notices in the top banner, and resyncs on reconnect / resume
 * (deleting a non-forced notice emits no event, so resume is the only signal).
 */
export function NotificationsRealtimeSync(): null {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) {
      broadcastBannerStore.clear();
      return;
    }
    const key = notificationKeys.broadcasts();
    const refetch = () => void queryClient.invalidateQueries({ queryKey: key });
    const update = (fn: (inbox: BroadcastsInboxResponse) => BroadcastsInboxResponse) =>
      queryClient.setQueryData<BroadcastsInboxResponse>(key, (prev) => fn(prev ?? EMPTY_INBOX));

    const onIncoming = (reminded: boolean) => (raw: unknown) => {
      const broadcast = normalizeBroadcast(Array.isArray(raw) ? raw[0] : raw);
      if (!broadcast) {
        refetch();
        return;
      }
      update((inbox) =>
        reminded ? applyRemindedBroadcast(inbox, broadcast) : applyIncomingBroadcast(inbox, broadcast),
      );
      if (broadcast.category !== "FORCED") broadcastBannerStore.show(broadcast.id);
    };

    const onRemoved = (raw: unknown) => {
      const id = readRemovedId(raw);
      if (!id) {
        refetch();
        return;
      }
      const wasForced = queryClient.getQueryData<BroadcastsInboxResponse>(key)?.forcedBroadcast?.id === id;
      update((inbox) => applyRemovedBroadcast(inbox, id));
      broadcastBannerStore.clear(id);
      if (wasForced) refetch();
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    const unsubs = [
      socketService.on(SOCKET_EVENTS.ADMIN_BROADCAST, onIncoming(false)),
      socketService.on(SOCKET_EVENTS.ADMIN_BROADCAST_REMIND, onIncoming(true)),
      socketService.on(SOCKET_EVENTS.ADMIN_BROADCAST_REMOVED, onRemoved),
      socketService.onReconnect(refetch),
    ];
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      unsubs.forEach((unsub) => unsub());
    };
  }, [isAuthenticated, queryClient]);

  return null;
}

export function useBroadcastsQuery() {
  const { isAuthenticated } = useAuth();
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: notificationKeys.broadcasts(),
    queryFn: () => notificationsApi.getBroadcasts(),
    enabled: isAuthenticated,
    staleTime: 60_000,
    // Socket events keep this fresh; poll only while realtime is down.
    refetchInterval: isSocketConnected ? false : 120_000,
  });
}

/** Optimistic dismiss with rollback; tracks the pending id per call via `variables`. */
export function useDismissBroadcastMutation() {
  const queryClient = useQueryClient();
  const key = notificationKeys.broadcasts();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.dismissBroadcast(id),
    onMutate: async (id) => {
      broadcastBannerStore.clear(id);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BroadcastsInboxResponse>(key);
      if (previous) queryClient.setQueryData(key, applyRemovedBroadcast(previous, id));
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

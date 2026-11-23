"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-context";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { notificationsApi } from "./notifications.api";
import type { AdminBroadcast, BroadcastsInboxResponse } from "./notifications.types";

export const notificationKeys = {
  all: ["notifications"] as const,
  broadcasts: () => [...notificationKeys.all, "broadcasts"] as const,
};

/** Mount once in the app shell: applies broadcast socket events to the cache. */
export function NotificationsRealtimeSync(): null {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleBroadcastIncoming = (raw: unknown) => {
      const incoming = raw as Partial<AdminBroadcast> | null;
      if (!incoming?.id) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.broadcasts() });
        return;
      }

      queryClient.setQueryData<BroadcastsInboxResponse>(
        notificationKeys.broadcasts(),
        (prev) => {
          const base: BroadcastsInboxResponse = prev || {
            broadcasts: [],
            forcedBroadcast: null,
            unreadCount: 0,
          };

          if (incoming.category === "FORCED" && incoming.forcedLive) {
            return {
              ...base,
              forcedBroadcast: incoming as AdminBroadcast,
            };
          }

          if (incoming.category === "FORCED" && incoming.forcedLive === false) {
            return {
              ...base,
              forcedBroadcast:
                base.forcedBroadcast?.id === incoming.id ? null : base.forcedBroadcast,
            };
          }

          const exists = base.broadcasts.some((item) => item.id === incoming.id);
          const nextBroadcasts = exists
            ? base.broadcasts.map((item) =>
                item.id === incoming.id ? (incoming as AdminBroadcast) : item,
              )
            : [incoming as AdminBroadcast, ...base.broadcasts];

          return {
            ...base,
            broadcasts: nextBroadcasts,
            unreadCount: nextBroadcasts.filter((item) => item.category === "DISMISSIBLE").length,
          };
        },
      );
    };

    const handleBroadcastRemoved = (raw: unknown) => {
      const payload = raw as { id?: string } | null;
      if (!payload?.id) {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.broadcasts() });
        return;
      }

      queryClient.setQueryData<BroadcastsInboxResponse>(
        notificationKeys.broadcasts(),
        (prev) => {
          if (!prev) return prev;
          const nextBroadcasts = prev.broadcasts.filter((item) => item.id !== payload.id);
          return {
            broadcasts: nextBroadcasts,
            forcedBroadcast:
              prev.forcedBroadcast?.id === payload.id ? null : prev.forcedBroadcast,
            unreadCount: nextBroadcasts.filter((item) => item.category === "DISMISSIBLE").length,
          };
        },
      );
    };

    const unsubNew = socketService.on(SOCKET_EVENTS.ADMIN_BROADCAST, handleBroadcastIncoming);
    const unsubRemind = socketService.on(
      SOCKET_EVENTS.ADMIN_BROADCAST_REMIND,
      handleBroadcastIncoming,
    );
    const unsubRemoved = socketService.on(
      SOCKET_EVENTS.ADMIN_BROADCAST_REMOVED,
      handleBroadcastRemoved,
    );

    return () => {
      unsubNew();
      unsubRemind();
      unsubRemoved();
    };
  }, [isAuthenticated, queryClient]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return socketService.onReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.broadcasts() });
    });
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

export function useDismissBroadcastMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => notificationsApi.dismissBroadcast(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.broadcasts() });
      const previous = queryClient.getQueryData<BroadcastsInboxResponse>(
        notificationKeys.broadcasts(),
      );

      queryClient.setQueryData<BroadcastsInboxResponse>(
        notificationKeys.broadcasts(),
        (prev) => {
          if (!prev) return prev;
          const nextBroadcasts = prev.broadcasts.filter((item) => item.id !== id);
          return {
            ...prev,
            broadcasts: nextBroadcasts,
            unreadCount: nextBroadcasts.filter((item) => item.category === "DISMISSIBLE").length,
          };
        },
      );

      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(notificationKeys.broadcasts(), ctx.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.broadcasts() });
    },
  });
}

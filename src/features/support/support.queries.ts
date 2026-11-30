"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import { getLocalNotificationPreferences } from "@/features/notifications/notification-preferences";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { supportApi } from "./support.api";
import type { CreateSupportMessageDto } from "./support.types";

export const supportKeys = {
  all: ["support"] as const,
  messages: (page = 1) => [...supportKeys.all, "messages", page] as const,
  unreadCount: () => [...supportKeys.all, "unread-count"] as const,
};

/** Mount once in the app shell: refreshes support data on realtime events and reconnects. */
export function SupportRealtimeSync(): null {
  const t = useTranslations();
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;
    const refreshSupport = () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    };
    const onSupportReply = (raw: unknown) => {
      refreshSupport();
      if (
        getLocalNotificationPreferences().supportReplyAlert &&
        typeof window !== "undefined" &&
        !window.location.pathname.includes("/support")
      ) {
        const payload = (raw && typeof raw === "object" ? raw : null) as { message?: string } | null;
        const msg = payload?.message || t("toastSupportReply");
        toast.info(msg);
      }
    };
    const unsubs = [
      socketService.on(SOCKET_EVENTS.SUPPORT_REPLY, onSupportReply),
      socketService.on(SOCKET_EVENTS.SUPPORT_UPDATED, refreshSupport),
      // Reconnect resync: handled once for the whole app by `ReconnectResync`.
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [isAuthenticated, queryClient, t]);

  return null;
}

export function useMySupportMessagesQuery(page = 1) {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: supportKeys.messages(page),
    queryFn: () => supportApi.getMyMessages(page, 20),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}

export function useSupportUnreadCountQuery() {
  const { isAuthenticated } = useAuth();
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: supportKeys.unreadCount(),
    queryFn: () => supportApi.getUnreadReplyCount(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    // Socket events keep this fresh; poll only while realtime is down.
    refetchInterval: isSocketConnected ? false : 60_000,
  });
}

export function useCreateSupportMessageMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSupportMessageDto) => supportApi.createMessage(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    },
  });
}

export function useMarkSupportSeenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => supportApi.markSeen(),
    onSuccess: () => {
      queryClient.setQueryData(supportKeys.unreadCount(), 0);
      void queryClient.invalidateQueries({ queryKey: supportKeys.messages(1) });
    },
  });
}

"use client";

import { useEffect, useRef } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { usePathname, useRouter } from "@/i18n/navigation";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { haptics } from "@/lib/telegram/haptics";
import { supportApi } from "./support.api";
import type { CreateSupportMessageDto } from "./support.types";

const PAGE_SIZE = 20;

export const supportKeys = {
  all: ["support"] as const,
  messages: () => [...supportKeys.all, "messages"] as const,
  unreadCount: () => [...supportKeys.all, "unread-count"] as const,
};

/**
 * Mount once in the app shell. `support:reply` is the only support event players
 * receive (`support:updated` goes to admins); refresh, and tell the player unless
 * they are already looking at the support screen.
 */
export function SupportRealtimeSync(): null {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const t = useTranslations("messagesFlow");
  const router = useRouter();
  const pathname = usePathname();
  const latestRef = useRef({ pathname, t, router });
  useEffect(() => {
    latestRef.current = { pathname, t, router };
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    const refreshSupport = () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    };
    const onReply = () => {
      refreshSupport();
      const { pathname: currentPath, t: translate, router: nav } = latestRef.current;
      if (currentPath.startsWith("/support")) return;
      haptics.notification("success");
      toast.info(translate("supportReplyToast"), {
        action: { label: translate("supportReplyToastView"), onClick: () => nav.push("/support") },
      });
    };
    const unsubs = [
      socketService.on(SOCKET_EVENTS.SUPPORT_REPLY, onReply),
      socketService.onReconnect(refreshSupport),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [isAuthenticated, queryClient]);

  return null;
}

/** Paged "my messages" (newest first) with load-more. */
export function useMySupportMessagesQuery() {
  const { isAuthenticated } = useAuth();
  return useInfiniteQuery({
    queryKey: supportKeys.messages(),
    queryFn: ({ pageParam }) => supportApi.getMyMessages(pageParam, PAGE_SIZE),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.pagination.page < last.pagination.totalPages ? last.pagination.page + 1 : undefined,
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
      void queryClient.invalidateQueries({ queryKey: supportKeys.messages() });
    },
  });
}

export function useMarkSupportSeenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => supportApi.markSeen(),
    onMutate: () => {
      queryClient.setQueryData(supportKeys.unreadCount(), 0);
    },
    onSuccess: () => {
      // Refresh playerSeenAt so replies stop counting as unread.
      void queryClient.invalidateQueries({ queryKey: supportKeys.messages() });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.unreadCount() });
    },
  });
}

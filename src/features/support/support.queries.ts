"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { supportApi } from "./support.api";
import type { CreateSupportMessageDto } from "./support.types";

export const supportKeys = {
  all: ["support"] as const,
  messages: (page = 1) => [...supportKeys.all, "messages", page] as const,
  unreadCount: () => [...supportKeys.all, "unread-count"] as const,
};

export function useMySupportMessagesQuery(page = 1) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const refreshSupport = () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    };

    const unsubReply = socketService.on(SOCKET_EVENTS.SUPPORT_REPLY, refreshSupport);
    const unsubUpdated = socketService.on(SOCKET_EVENTS.SUPPORT_UPDATED, refreshSupport);

    return () => {
      unsubReply();
      unsubUpdated();
    };
  }, [isAuthenticated, queryClient]);

  return useQuery({
    queryKey: supportKeys.messages(page),
    queryFn: () => supportApi.getMyMessages(page, 20),
    enabled: isAuthenticated,
    staleTime: 30_000,
  });
}

export function useSupportUnreadCountQuery() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleReply = () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.unreadCount() });
      void queryClient.invalidateQueries({ queryKey: supportKeys.messages(1) });
    };

    const unsubReply = socketService.on(SOCKET_EVENTS.SUPPORT_REPLY, handleReply);
    const unsubUpdated = socketService.on(SOCKET_EVENTS.SUPPORT_UPDATED, handleReply);

    return () => {
      unsubReply();
      unsubUpdated();
    };
  }, [isAuthenticated, queryClient]);

  return useQuery({
    queryKey: supportKeys.unreadCount(),
    queryFn: () => supportApi.getUnreadReplyCount(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 60_000,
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

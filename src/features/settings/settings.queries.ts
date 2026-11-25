"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authKeys } from "@/features/auth/auth.queries";
import { useAuth } from "@/features/auth/auth-context";
import { type User } from "@/features/auth/auth.types";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS, type UserFeatureSettingsPayload } from "@/lib/socket/socket-events";
import { settingsApi } from "./settings.api";
import type {
  FeatureSettings,
  GamePushMode,
  UpdateFeatureSettingsDto,
} from "./settings.types";

export const settingsKeys = {
  all: ["settings"] as const,
  featureSettings: () => [...settingsKeys.all, "feature-settings"] as const,
  supportConfig: () => [...settingsKeys.all, "support-config"] as const,
};

/**
 * Mount once globally in TmaLayoutClient. Keeps Auto-Mark / Auto-Bingo permissions
 * synced in realtime and reconciles after socket reconnects.
 */
export function FeatureSettingsRealtimeSync(): null {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const unsubSettings = socketService.on(SOCKET_EVENTS.USER_FEATURE_SETTINGS, (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as UserFeatureSettingsPayload | null;
      if (!payload) return;
      queryClient.setQueryData<FeatureSettings>(settingsKeys.featureSettings(), (prev) => ({
        autoMarkGranted: payload.autoMarkGranted ?? prev?.autoMarkGranted ?? false,
        autoMarkEnabled: payload.autoMarkEnabled ?? prev?.autoMarkEnabled ?? false,
        autoBingoGranted: payload.autoBingoGranted ?? prev?.autoBingoGranted ?? false,
        autoBingoEnabled: payload.autoBingoEnabled ?? prev?.autoBingoEnabled ?? false,
        featureSettingsVersion:
          payload.featureSettingsVersion ?? prev?.featureSettingsVersion ?? 0,
      }));

      queryClient.setQueryData<User>(authKeys.currentUser(), (prev) =>
        prev
          ? {
              ...prev,
              autoMarkGranted: payload.autoMarkGranted ?? prev.autoMarkGranted,
              autoMarkEnabled: payload.autoMarkEnabled ?? prev.autoMarkEnabled,
              autoBingoGranted: payload.autoBingoGranted ?? prev.autoBingoGranted,
              autoBingoEnabled: payload.autoBingoEnabled ?? prev.autoBingoEnabled,
              featureSettingsVersion:
                payload.featureSettingsVersion ?? prev.featureSettingsVersion,
            }
          : prev,
      );
    });

    const unsubReconnect = socketService.onReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.featureSettings() });
    });

    return () => {
      unsubSettings();
      unsubReconnect();
    };
  }, [isAuthenticated, queryClient]);

  return null;
}

export function useFeatureSettingsQuery() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: settingsKeys.featureSettings(),
    queryFn: () => settingsApi.getFeatureSettings(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

export function useUpdateFeatureSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateFeatureSettingsDto) =>
      settingsApi.updateFeatureSettings(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(settingsKeys.featureSettings(), updated);
      queryClient.setQueryData<User>(authKeys.currentUser(), (prev) =>
        prev
          ? {
              ...prev,
              autoMarkEnabled: updated.autoMarkEnabled,
              autoBingoEnabled: updated.autoBingoEnabled,
              autoMarkGranted: updated.autoMarkGranted,
              autoBingoGranted: updated.autoBingoGranted,
              featureSettingsVersion: updated.featureSettingsVersion,
            }
          : prev,
      );
    },
  });
}

export function useUpdateNotificationPreferencesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (gamePushMode: GamePushMode) =>
      settingsApi.updateNotificationPreferences(gamePushMode),
    // Optimistic: reflect the choice immediately, roll back if the server rejects it.
    onMutate: async (gamePushMode) => {
      await queryClient.cancelQueries({ queryKey: authKeys.currentUser() });
      const previous = queryClient.getQueryData<User | null>(authKeys.currentUser());
      if (previous) {
        queryClient.setQueryData<User>(authKeys.currentUser(), { ...previous, gamePushMode });
      }
      return { previous };
    },
    onError: (_err, _mode, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(authKeys.currentUser(), ctx.previous);
    },
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(authKeys.currentUser(), updatedUser);
    },
  });
}

export function useSupportConfigQuery() {
  return useQuery({
    queryKey: settingsKeys.supportConfig(),
    queryFn: () => settingsApi.getSupportConfig(),
    staleTime: 5 * 60_000,
  });
}

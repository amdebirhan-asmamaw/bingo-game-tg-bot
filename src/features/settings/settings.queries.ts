"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth";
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

export function useFeatureSettingsQuery() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;

    const unsub = socketService.on(SOCKET_EVENTS.USER_FEATURE_SETTINGS, (raw: unknown) => {
      const payload = raw as UserFeatureSettingsPayload | null;
      if (!payload) return;
      queryClient.setQueryData<FeatureSettings>(settingsKeys.featureSettings(), (prev) => ({
        autoMarkGranted: payload.autoMarkGranted ?? prev?.autoMarkGranted ?? false,
        autoMarkEnabled: payload.autoMarkEnabled ?? prev?.autoMarkEnabled ?? false,
        autoBingoGranted: payload.autoBingoGranted ?? prev?.autoBingoGranted ?? false,
        autoBingoEnabled: payload.autoBingoEnabled ?? prev?.autoBingoEnabled ?? false,
        featureSettingsVersion:
          payload.featureSettingsVersion ?? prev?.featureSettingsVersion ?? 0,
      }));
    });

    return () => unsub();
  }, [isAuthenticated, queryClient]);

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
    },
  });
}

export function useUpdateNotificationPreferencesMutation() {
  return useMutation({
    mutationFn: (gamePushMode: GamePushMode) =>
      settingsApi.updateNotificationPreferences(gamePushMode),
  });
}

export function useSupportConfigQuery() {
  return useQuery({
    queryKey: settingsKeys.supportConfig(),
    queryFn: () => settingsApi.getSupportConfig(),
    staleTime: 5 * 60_000,
  });
}

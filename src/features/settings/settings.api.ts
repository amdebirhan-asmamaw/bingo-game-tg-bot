import { apiClient } from "@/lib/http/api-client";
import type { User } from "@/features/auth/auth.types";
import {
  DEFAULT_PUBLIC_SUPPORT_CONFIG,
  type FeatureSettings,
  type GamePushMode,
  type PublicSupportConfig,
  type UpdateFeatureSettingsDto,
} from "./settings.types";

export const settingsApi = {
  async getFeatureSettings(): Promise<FeatureSettings> {
    const { data } = await apiClient.get<FeatureSettings>("/users/me/feature-settings");
    return data;
  },

  async updateFeatureSettings(payload: UpdateFeatureSettingsDto): Promise<FeatureSettings> {
    const { data } = await apiClient.patch<FeatureSettings>(
      "/users/me/feature-settings",
      payload,
    );
    return data;
  },

  async updateNotificationPreferences(
    gamePushMode: GamePushMode,
  ): Promise<User> {
    const { data } = await apiClient.patch<User>(
      "/users/me/notification-preferences",
      { gamePushMode },
    );
    return data;
  },

  async getSupportConfig(): Promise<PublicSupportConfig> {
    const { data } = await apiClient.get<Partial<PublicSupportConfig>>("/games/support-config");
    return {
      phoneNumber1: data?.phoneNumber1?.trim() || DEFAULT_PUBLIC_SUPPORT_CONFIG.phoneNumber1,
      phoneNumber2: data?.phoneNumber2?.trim() || DEFAULT_PUBLIC_SUPPORT_CONFIG.phoneNumber2,
      telegramUsername:
        data?.telegramUsername?.trim().replace(/^@/, "") ||
        DEFAULT_PUBLIC_SUPPORT_CONFIG.telegramUsername,
      termsBody: data?.termsBody?.trim() || DEFAULT_PUBLIC_SUPPORT_CONFIG.termsBody,
    };
  },
};

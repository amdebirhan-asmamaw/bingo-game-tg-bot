import { apiClient } from "@/lib/http/api-client";
import type {
  FeatureSettings,
  GamePushMode,
  PublicSupportConfig,
  UpdateFeatureSettingsDto,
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
  ): Promise<{ gamePushMode: GamePushMode }> {
    const { data } = await apiClient.patch<{ gamePushMode: GamePushMode }>(
      "/users/me/notification-preferences",
      { gamePushMode },
    );
    return data;
  },

  async getSupportConfig(): Promise<PublicSupportConfig> {
    const { data } = await apiClient.get<PublicSupportConfig>("/games/support-config");
    return data || {};
  },
};

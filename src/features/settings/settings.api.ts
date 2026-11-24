import { apiClient } from "@/lib/http/api-client";
import type { User } from "@/features/auth/auth.types";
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
  ): Promise<User> {
    const { data } = await apiClient.patch<User>(
      "/users/me/notification-preferences",
      { gamePushMode },
    );
    return data;
  },

  async getSupportConfig(): Promise<PublicSupportConfig> {
    const { data } = await apiClient.get<Partial<PublicSupportConfig> | null>("/games/support-config");
    const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    return {
      phoneNumber1: text(data?.phoneNumber1),
      phoneNumber2: text(data?.phoneNumber2),
      telegramUsername: text(data?.telegramUsername).replace(/^@/, ""),
      termsBody: text(data?.termsBody),
    };
  },
};

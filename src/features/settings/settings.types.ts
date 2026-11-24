export type GamePushMode = "ALWAYS" | "REGISTERED_ONLY" | "OFF";

export interface FeatureSettings {
  autoMarkGranted: boolean;
  autoMarkEnabled: boolean;
  autoBingoGranted: boolean;
  autoBingoEnabled: boolean;
  featureSettingsVersion: number;
}

export interface UpdateFeatureSettingsDto {
  autoMarkEnabled?: boolean;
  autoBingoEnabled?: boolean;
}

export interface UpdateNotificationPreferencesDto {
  gamePushMode: GamePushMode;
}

/** `GET /games/support-config` (admin-managed contact details and terms). */
export interface PublicSupportConfig {
  phoneNumber1: string;
  phoneNumber2: string;
  /** Telegram username without the leading "@". */
  telegramUsername: string;
  termsBody: string;
}

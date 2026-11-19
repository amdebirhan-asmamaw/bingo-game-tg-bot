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

export interface LocalNotificationPreferences {
  gamePushMode: GamePushMode;
  newRoundAlert: boolean;
  depositStatusAlert: boolean;
  withdrawalStatusAlert: boolean;
  supportReplyAlert: boolean;
}

export interface PublicSupportConfig {
  supportUrl?: string;
  telegramChannelUrl?: string;
  telegramGroupUrl?: string;
  termsUrl?: string;
  termsText?: string;
  minDepositAmount?: number;
  maxDepositAmount?: number;
  minWithdrawalAmount?: number;
  maxWithdrawalAmount?: number;
}

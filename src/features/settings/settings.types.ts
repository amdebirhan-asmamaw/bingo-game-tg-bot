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
  phoneNumber1: string;
  phoneNumber2: string;
  telegramUsername: string;
  termsBody: string;
}

export const DEFAULT_PUBLIC_SUPPORT_CONFIG: PublicSupportConfig = {
  phoneNumber1: "0961355799",
  phoneNumber2: "0983299318",
  telegramUsername: "friendschewata",
  termsBody: `Friends Bingo - Terms and Conditions

1. Eligibility
You must meet the legal age and local requirements to play bingo games and use wallet features in your region.

2. Accounts
You are responsible for keeping your login details secure. One account per player unless approved by support.

3. Wallet and payments
Deposits and withdrawals are processed according to admin verification rules. Incorrect payment details may delay payouts.

4. Gameplay
Cartela registration, live calls, and bingo claims follow the active game rules shown before each round. Invalid claims may be rejected.

5. Fair play
Abuse, automation, collusion, or attempts to manipulate game outcomes may result in account suspension.

6. Support
For help, contact us using the phone number or Telegram link in the app menu.

7. Changes
These terms may be updated. Continued use of the app means you accept the latest version.`,
};

export function toTelHref(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `tel:+251${digits.slice(1)}`;
  }
  if (digits.startsWith("251") && digits.length >= 12) {
    return `tel:+${digits}`;
  }
  return `tel:${phoneNumber.trim()}`;
}

export function toTelegramHandleUrl(username: string): string {
  const clean = username.trim().replace(/^@/, "");
  return `https://t.me/${clean}`;
}

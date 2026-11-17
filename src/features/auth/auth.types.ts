export interface UserWallet {
  id: string;
  balance: number;
  bonusCartelas: number;
  bigGameTicketBalance?: number;
}

export interface User {
  id: string;
  fullName: string;
  phoneNumber: string;
  role: "PLAYER" | "ADMIN";
  status: "ACTIVE" | "BLOCKED";
  telegramId?: string | null;
  telegramUsername?: string | null;
  autoMarkGranted: boolean;
  autoBingoGranted: boolean;
  autoMarkEnabled: boolean;
  autoBingoEnabled: boolean;
  hasPassword?: boolean;
  createdAt?: string;
  wallet?: UserWallet | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  refreshToken?: string;
}

export interface SetPasswordRequest {
  otp: string;
  newPassword: string;
  refreshToken?: string;
}

export interface AuthSession {
  id: string;
  createdAt: string;
  lastActiveAt?: string;
  userAgent?: string;
  deviceLabel?: string;
  isCurrent?: boolean;
}

export type TelegramAuthStatus = "authenticated" | "needs_phone";

export interface TelegramAuthStartSuccess {
  status: "authenticated";
  accessToken: string;
  refreshToken: string;
  user: User;
  welcomeBonusCartelasAwarded?: number;
}

export interface TelegramAuthStartNeedsPhone {
  status: "needs_phone";
  ticket: string;
  expiresAt: string;
}

export type TelegramStartResponse = TelegramAuthStartSuccess | TelegramAuthStartNeedsPhone;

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
  gamePushMode?: "ALWAYS" | "REGISTERED_ONLY" | "OFF";
  telegramId?: string | null;
  telegramUsername?: string | null;
  telegramFirstName?: string | null;
  username?: string | null;
  phone?: string | null;
  autoMarkGranted: boolean;
  autoBingoGranted: boolean;
  autoMarkEnabled: boolean;
  autoBingoEnabled: boolean;
  effectiveAutoMark?: boolean;
  effectiveAutoBingo?: boolean;
  featureSettingsVersion?: number;
  hasPassword?: boolean;
  telegramLinked?: boolean;
  createdAt?: string;
  updatedAt?: string;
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
  deviceId?: string;
  platform?: string;
  deviceLabel?: string;
  userAgent?: string;
  lastUsedAt?: string;
  lastActiveAt?: string;
  createdAt: string;
  expiresAt?: string;
  isCurrent?: boolean;
}

export type TelegramAuthStatus = "authenticated" | "needs_phone";

export type WelcomeBonusDeniedReason =
  | "USER_ALREADY_CLAIMED"
  | "DEVICE_ALREADY_CLAIMED"
  | string;

export interface TelegramAuthStartSuccess {
  status: "authenticated";
  user: User;
  welcomeBonusCartelasAwarded?: number;
  welcomeBonusDeniedReason?: WelcomeBonusDeniedReason | null;
}

export interface TelegramAuthStartNeedsPhone {
  status: "needs_phone";
  ticket: string;
  expiresAt: string;
}

export type TelegramStartResponse = TelegramAuthStartSuccess | TelegramAuthStartNeedsPhone;

export type AuthModalMode =
  | "guest_prompt"
  | "login"
  | "register"
  | "forgot_password"
  | "link_phone";

export interface LoginCredentials {
  phoneNumber: string;
  password: string;
  deviceId?: string;
}

export interface RegisterCredentials {
  fullName: string;
  phoneNumber: string;
  password: string;
  otp: string;
  deviceId?: string;
}

export interface RegisterDraft {
  fullName: string;
  phoneNumber: string;
  password: string;
}

export interface ResetPasswordCredentials {
  phoneNumber: string;
  otp: string;
  newPassword: string;
}

export interface AuthSuccessResponse {
  user: User;
  welcomeBonusCartelasAwarded?: number;
  welcomeBonusDeniedReason?: WelcomeBonusDeniedReason | null;
}

export interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isTelegramUser: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  pendingPhoneTicket: string | null;
  openAuthModal: (mode?: AuthModalMode, ticket?: string | null) => void;
  closeAuthModal: () => void;
  requireAuth: (onAuthorized: () => void, promptMode?: AuthModalMode) => void;
  logout: () => Promise<void>;
  refetchUser: () => Promise<unknown>;
}

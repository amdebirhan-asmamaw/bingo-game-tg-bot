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

export type CompleteTelegramContactResult =
  | ({ status: "authenticated" } & AuthSuccessResponse)
  | { status: "needs_password"; ticket: string; expiresAt: string };

export interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isTelegramUser: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  pendingPhoneTicket: string | null;
  /** When the connect ticket stops working (ISO); null when unknown. */
  pendingPhoneExpiresAt: string | null;
  /** A `telegram/start` request is in flight. */
  isConnectingTelegram: boolean;
  /** Set when a Telegram sign-in was refused because the account is blocked. */
  blockedReason: string | null;
  /** Sign in with the Mini App's Telegram account (single shared request). */
  connectWithTelegram: (options?: {
    silent?: boolean;
  }) => Promise<"authenticated" | "needs_phone" | "blocked" | "failed">;
  openAuthModal: (mode?: AuthModalMode, ticket?: string | null) => void;
  closeAuthModal: (options?: { keepPendingAction?: boolean }) => void;
  requireAuth: (onAuthorized: () => void, promptMode?: AuthModalMode) => void;
  logout: () => Promise<void>;
  refetchUser: () => Promise<unknown>;
}

/** Auth-modal UI state: changes often, so it lives in its own context. */
export type AuthModalState = Pick<
  AuthContextValue,
  "authModalOpen" | "authModalMode" | "pendingPhoneTicket" | "pendingPhoneExpiresAt" | "isConnectingTelegram"
>;

/** Who is signed in + auth actions (stable identities): what most screens need. */
export type AuthSessionValue = Omit<AuthContextValue, keyof AuthModalState>;

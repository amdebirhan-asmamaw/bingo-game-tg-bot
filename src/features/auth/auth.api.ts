import { getSession, signIn, signOut } from "next-auth/react";
import { apiClient } from "@/lib/http/api-client";
import {
  AuthSession,
  AuthSuccessResponse,
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
  TelegramLinkChallengeResponse,
  TelegramStartResponse,
  User,
} from "./auth.types";
import { authPreferences } from "@/lib/auth/auth-preferences";
import { getClientDeviceMeta } from "@/lib/auth/device-meta";
import { getDeviceId } from "@/lib/auth/device-id";
import { normalizeEthiopianPhone } from "@/lib/utils/phone.util";

type StatusMessageResponse = { success?: boolean; message?: string };

export class AccountBlockedAuthError extends Error {
  public readonly reason: string;
  constructor(reason: string) {
    super(reason);
    this.name = "AccountBlockedAuthError";
    this.reason = reason;
  }
}

function throwIfSignInError(error: string | null | undefined): void {
  if (!error) return;
  if (error.startsWith("USER_BLOCKED|")) {
    throw new AccountBlockedAuthError(error.slice("USER_BLOCKED|".length));
  }
  throw new Error(error);
}

function normalizeUserPayload(raw: unknown): User {
  if (raw && typeof raw === "object" && "user" in raw) {
    const wrapped = raw as { user?: User };
    if (wrapped.user && typeof wrapped.user === "object") {
      return wrapped.user;
    }
  }
  return raw as User;
}

export const authApi = {
  async telegramStart(initData?: string, deviceId?: string): Promise<TelegramStartResponse> {
    const meta = getClientDeviceMeta();
    const result = await signIn("telegram", {
      initData: initData?.trim() || "",
      deviceId: deviceId || meta.deviceId,
      platform: meta.platform,
      deviceLabel: meta.deviceLabel,
      userAgent: meta.userAgent,
      redirect: false,
    });

    if (result?.error) {
      if (result.error.startsWith("NEEDS_PHONE|")) {
        const [, ticket = "", expiresAt = ""] = result.error.split("|");
        return {
          status: "needs_phone",
          ticket,
          expiresAt,
        };
      }
      throwIfSignInError(result.error);
    }

    if (!result?.ok) {
      throw new Error("Telegram authentication failed");
    }

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      status: "authenticated",
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session?.welcomeBonusDeniedReason ?? null,
      bonusGranted: session?.bonusGranted,
    };
  },

  async requestTelegramOtp(ticket: string, phoneNumber: string): Promise<StatusMessageResponse> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/telegram/request-otp", {
      ticket,
      phoneNumber: normalizedPhone,
    });
    return data;
  },

  async completeTelegramAuth(
    ticket: string,
    phoneNumber: string,
    otp: string,
    deviceId?: string,
  ): Promise<AuthSuccessResponse> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const meta = getClientDeviceMeta();
    const result = await signIn("telegram-complete", {
      ticket,
      phoneNumber: normalizedPhone,
      otp: otp.trim(),
      deviceId: deviceId || meta.deviceId,
      platform: meta.platform,
      deviceLabel: meta.deviceLabel,
      userAgent: meta.userAgent,
      redirect: false,
    });

    throwIfSignInError(result?.error);
    if (!result?.ok) {
      throw new Error("Invalid OTP code");
    }

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session?.welcomeBonusDeniedReason ?? null,
      bonusGranted: session?.bonusGranted,
    };
  },

  async login(credentials: LoginCredentials): Promise<AuthSuccessResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const meta = getClientDeviceMeta();
    const result = await signIn("credentials", {
      phoneNumber,
      password: credentials.password,
      deviceId: credentials.deviceId || meta.deviceId,
      platform: meta.platform,
      deviceLabel: meta.deviceLabel,
      userAgent: meta.userAgent,
      redirect: false,
    });

    throwIfSignInError(result?.error);
    if (!result?.ok) {
      throw new Error("Invalid phone number or password");
    }

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session?.welcomeBonusDeniedReason ?? null,
      bonusGranted: session?.bonusGranted,
    };
  },

  async requestRegisterOtp(phoneNumber: string): Promise<StatusMessageResponse> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/request-register-otp", {
      phoneNumber: normalizedPhone,
    });
    return data;
  },

  async register(credentials: RegisterCredentials): Promise<AuthSuccessResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const meta = getClientDeviceMeta();
    const result = await signIn("register", {
      fullName: credentials.fullName.trim(),
      phoneNumber,
      password: credentials.password,
      otp: credentials.otp.trim(),
      deviceId: credentials.deviceId || meta.deviceId,
      platform: meta.platform,
      deviceLabel: meta.deviceLabel,
      userAgent: meta.userAgent,
      redirect: false,
    });

    throwIfSignInError(result?.error);
    if (!result?.ok) {
      throw new Error("Registration failed");
    }

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session?.welcomeBonusDeniedReason ?? null,
      bonusGranted: session?.bonusGranted,
    };
  },

  async requestPasswordResetOtp(phoneNumber: string): Promise<StatusMessageResponse> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/request-password-reset-otp", {
      phoneNumber: normalizedPhone,
    });
    return data;
  },

  async resetPassword(credentials: ResetPasswordCredentials): Promise<StatusMessageResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const { data } = await apiClient.post<StatusMessageResponse>(
      "/auth/reset-password",
      {
        phoneNumber,
        otp: credentials.otp.trim(),
        newPassword: credentials.newPassword,
      },
      { skipSessionExpiredHandler: true },
    );
    return data;
  },

  async getMe(): Promise<User> {
    const { data } = await apiClient.get<User>("/users/me");
    return data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<StatusMessageResponse> {
    // BFF injects server-side refreshToken so NestJS keeps current session active
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/change-password", {
      currentPassword,
      newPassword,
    });
    return data;
  },

  async requestSetPasswordOtp(): Promise<StatusMessageResponse> {
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/request-set-password-otp", {});
    return data;
  },

  async setPassword(otp: string, newPassword: string): Promise<StatusMessageResponse> {
    // BFF injects server-side refreshToken
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/set-password", {
      otp: otp.trim(),
      newPassword,
    });
    return data;
  },

  async getSessions(): Promise<AuthSession[]> {
    const { data } = await apiClient.get<AuthSession[] | { sessions: AuthSession[] }>("/auth/sessions", {
      params: { deviceId: getDeviceId() },
    });
    if (Array.isArray(data)) return data;
    if (
      data &&
      typeof data === "object" &&
      "sessions" in data &&
      Array.isArray((data as { sessions: AuthSession[] }).sessions)
    ) {
      return (data as { sessions: AuthSession[] }).sessions;
    }
    return [];
  },

  async revokeSession(sessionId: string): Promise<StatusMessageResponse> {
    const { data } = await apiClient.delete<StatusMessageResponse>(
      `/auth/sessions/${encodeURIComponent(sessionId)}`,
    );
    return data || { success: true };
  },

  async logoutOtherSessions(): Promise<{ message?: string }> {
    const { data } = await apiClient.post<{ message?: string }>(
      "/auth/sessions/logout-others",
      { deviceId: getDeviceId() },
    );
    return data || {};
  },

  /**
   * Starts Mini App Telegram linking via server-side `POST /auth/telegram/start`
   * (`initData` WebApp HMAC), returning a `needs_phone` challenge ticket to complete
   * via 4-digit SMS OTP on the current user's phone number.
   */
  async startTelegramLinkChallenge(initData: string): Promise<TelegramLinkChallengeResponse> {
    const trimmed = initData.trim();
    if (!trimmed) {
      throw new Error("Open Friends Bingo inside Telegram to link your Telegram account.");
    }
    const meta = getClientDeviceMeta();
    const { data } = await apiClient.post<TelegramLinkChallengeResponse>(
      "/api/auth/telegram-link-challenge",
      {
        initData: trimmed,
        ...meta,
      },
      { baseUrl: "" },
    );
    return data;
  },

  async unlinkTelegram(): Promise<User> {
    const { data } = await apiClient.post<User | { message?: string; user: User }>(
      "/auth/telegram/unlink",
      {},
    );
    return normalizeUserPayload(data);
  },

  async logout(): Promise<void> {
    authPreferences.setSignedOut(true);
    await signOut({ redirect: false });
  },
};

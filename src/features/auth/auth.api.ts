import { getSession, signIn, signOut } from "next-auth/react";
import { apiClient } from "@/lib/http/api-client";
import {
  AuthSession,
  AuthSuccessResponse,
  CompleteTelegramContactResult,
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
  TelegramStartResponse,
  User,
} from "./auth.types";
import { AUTH_ERROR, AuthFlowError, decodeAuthError } from "@/lib/auth/auth-errors";
import { authPreferences } from "@/lib/auth/auth-preferences";
import { getDeviceId } from "@/lib/auth/device-id";
import { normalizeEthiopianPhone } from "@/lib/utils/phone.util";

type StatusMessageResponse = { success?: boolean; message?: string };

async function resolvePostSignInSession() {
  const session = await getSession();
  if (!session?.authenticated || session?.error) {
    throw new Error("Session could not be established. Please enable cookies and try again.");
  }
  const user = session.user ?? (await authApi.getMe());
  return { session, user };
}

export const authApi = {
  /**
   * Sign in with the signed Telegram initData. An unlinked Telegram account returns
   * `needs_phone` with a single-use ticket for `completeTelegramWithContact`.
   * Throws `AuthFlowError` (blocked, unavailable, …) for every other outcome.
   */
  async telegramStart(initData?: string, deviceId?: string): Promise<TelegramStartResponse> {
    const result = await signIn("telegram", {
      initData: initData?.trim() || "",
      deviceId: deviceId || getDeviceId(),
      redirect: false,
    });

    if (result?.error) {
      const decoded = decodeAuthError(result.error);
      if (decoded.code === AUTH_ERROR.NEEDS_PHONE) {
        const [ticket = "", expiresAt = ""] = decoded.args;
        return { status: "needs_phone", ticket, expiresAt };
      }
      throw new AuthFlowError(decoded, "Telegram authentication failed");
    }
    if (!result?.ok) {
      throw new Error("Telegram authentication failed");
    }

    const { session, user } = await resolvePostSignInSession();
    authPreferences.setSignedOut(false);

    return {
      status: "authenticated",
      user,
      welcomeBonusCartelasAwarded: session.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session.welcomeBonusDeniedReason ?? null,
    };
  },

  /**
   * Finish connecting a Telegram account with the contact the user shared
   * (`WebApp.requestContact`), plus a chosen password when creating a new
   * or password-less account. Returns `needs_password` after phone verification
   * if a password must be set before finishing sign-in.
   */
  async completeTelegramWithContact(
    ticket: string,
    contactResponse?: string,
    password?: string,
  ): Promise<CompleteTelegramContactResult> {
    const result = await signIn("telegram-contact", {
      ticket,
      contactResponse: contactResponse ?? "",
      password: password ?? "",
      deviceId: getDeviceId(),
      redirect: false,
    });

    if (result?.error) {
      const decoded = decodeAuthError(result.error);
      if (decoded.code === AUTH_ERROR.NEEDS_PASSWORD) {
        const [nextTicket = ticket, expiresAt = ""] = decoded.args;
        return {
          status: "needs_password",
          ticket: nextTicket || ticket,
          expiresAt,
        };
      }
      throw new AuthFlowError(decoded, "Could not connect your Telegram account");
    }
    if (!result?.ok) {
      throw new Error("Could not connect your Telegram account");
    }

    const { session, user } = await resolvePostSignInSession();
    authPreferences.setSignedOut(false);

    return {
      status: "authenticated",
      user,
      welcomeBonusCartelasAwarded: session.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session.welcomeBonusDeniedReason ?? null,
    };
  },

  async login(credentials: LoginCredentials): Promise<AuthSuccessResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const result = await signIn("credentials", {
      phoneNumber,
      password: credentials.password,
      deviceId: credentials.deviceId || getDeviceId(),
      redirect: false,
    });

    if (result?.error) {
      throw new Error(result.error);
    }
    if (!result?.ok) {
      throw new Error("Invalid phone number or password");
    }

    const { session, user } = await resolvePostSignInSession();
    authPreferences.setSignedOut(false);

    return {
      user,
      welcomeBonusCartelasAwarded: session.welcomeBonusCartelasAwarded,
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
    const result = await signIn("register", {
      fullName: credentials.fullName.trim(),
      phoneNumber,
      password: credentials.password,
      otp: credentials.otp.trim(),
      deviceId: credentials.deviceId || getDeviceId(),
      redirect: false,
    });

    if (result?.error) {
      throw new Error(result.error);
    }
    if (!result?.ok) {
      throw new Error("Registration failed");
    }

    const { session, user } = await resolvePostSignInSession();
    authPreferences.setSignedOut(false);

    return {
      user,
      welcomeBonusCartelasAwarded: session.welcomeBonusCartelasAwarded,
      welcomeBonusDeniedReason: session.welcomeBonusDeniedReason ?? null,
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
    const { data } = await apiClient.post<StatusMessageResponse>("/auth/reset-password", {
      phoneNumber,
      otp: credentials.otp.trim(),
      newPassword: credentials.newPassword,
    });
    return data;
  },

  async getMe(): Promise<User> {
    const { data } = await apiClient.get<User>("/users/me");
    return data;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<StatusMessageResponse> {
    // The session route adds the cookie's refreshToken so NestJS keeps this session active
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
    // The session route adds the cookie's refreshToken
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
    if (data && typeof data === "object" && "sessions" in data && Array.isArray((data as { sessions: AuthSession[] }).sessions)) {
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

  async logoutOtherSessions(): Promise<{ revokedCount?: number; message?: string }> {
    const { data } = await apiClient.post<{ revokedCount?: number; message?: string }>(
      "/auth/sessions/logout-others",
      { deviceId: getDeviceId() },
    );
    return data || {};
  },

  async unlinkTelegram(): Promise<User> {
    const { data } = await apiClient.post<User>("/auth/telegram/unlink", {});
    return data;
  },

  /** Explicit logout: silent Telegram sign-in stays off for this Telegram account. */
  async logout(telegramUserId?: number | string | null): Promise<void> {
    authPreferences.setSignedOut(true, telegramUserId);
    await signOut({ redirect: false });
  },
};

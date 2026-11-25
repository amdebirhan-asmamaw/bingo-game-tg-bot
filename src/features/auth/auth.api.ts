import { getSession, signIn, signOut } from "next-auth/react";
import { apiClient } from "@/lib/http/api-client";
import {
  AuthSession,
  AuthSuccessResponse,
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
  TelegramStartResponse,
  User,
} from "./auth.types";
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
  async telegramStart(initData?: string, deviceId?: string): Promise<TelegramStartResponse> {
    const result = await signIn("telegram", {
      initData: initData?.trim() || "",
      deviceId: deviceId || getDeviceId(),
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
      throw new Error(result.error);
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
    const result = await signIn("telegram-complete", {
      ticket,
      phoneNumber: normalizedPhone,
      otp: otp.trim(),
      deviceId: deviceId || getDeviceId(),
      redirect: false,
    });

    if (result?.error) {
      throw new Error(result.error);
    }
    if (!result?.ok) {
      throw new Error("Invalid OTP code");
    }

    const { session, user } = await resolvePostSignInSession();
    authPreferences.setSignedOut(false);

    return {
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

  async linkTelegramFromInitData(initData: string): Promise<User> {
    const params = new URLSearchParams(initData.trim());
    const userJson = params.get("user");
    const authDateStr = params.get("auth_date");
    const hash = params.get("hash");
    if (!userJson || !authDateStr || !hash) {
      throw new Error("Open Friends Bingo inside Telegram to link your Telegram account.");
    }
    const parsedUser = JSON.parse(userJson) as {
      id: number;
      first_name?: string;
      last_name?: string;
      username?: string;
      photo_url?: string;
    };
    const { data } = await apiClient.post<User>("/auth/telegram/link", {
      telegram: {
        id: Number(parsedUser.id),
        ...(parsedUser.first_name ? { first_name: parsedUser.first_name } : {}),
        ...(parsedUser.last_name ? { last_name: parsedUser.last_name } : {}),
        ...(parsedUser.username ? { username: parsedUser.username } : {}),
        ...(parsedUser.photo_url ? { photo_url: parsedUser.photo_url } : {}),
        auth_date: Number(authDateStr),
        hash,
      },
    });
    return data;
  },

  async unlinkTelegram(): Promise<User> {
    const { data } = await apiClient.post<User>("/auth/telegram/unlink", {});
    return data;
  },

  async logout(): Promise<void> {
    authPreferences.setSignedOut(true);
    await signOut({ redirect: false });
  },
};

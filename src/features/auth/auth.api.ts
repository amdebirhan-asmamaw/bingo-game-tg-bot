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

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      status: "authenticated",
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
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

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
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

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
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

    authPreferences.setSignedOut(false);
    const session = await getSession();
    const user = session?.user ?? (await this.getMe());

    return {
      user,
      welcomeBonusCartelasAwarded: session?.welcomeBonusCartelasAwarded,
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
    const { data } = await apiClient.get<AuthSession[]>("/auth/sessions", {
      params: { deviceId: getDeviceId() },
    });
    return Array.isArray(data) ? data : [];
  },

  async logout(): Promise<void> {
    authPreferences.setSignedOut(true);
    await signOut({ redirect: false });
  },
};

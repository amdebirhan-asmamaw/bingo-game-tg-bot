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
import { tokenStorage } from "@/lib/auth/token-storage";
import { normalizeEthiopianPhone } from "@/lib/utils/phone.util";
import { getDeviceId } from "@/lib/auth/device-id";

export function parseTelegramInitData(initData: string) {
  const params = new URLSearchParams(initData);
  const userJson = params.get("user");
  const authDateStr = params.get("auth_date");
  const hash = params.get("hash");

  if (!userJson || !authDateStr || !hash) {
    return null;
  }

  try {
    const user = JSON.parse(userJson);
    return {
      id: Number(user.id),
      first_name: user.first_name || undefined,
      last_name: user.last_name || undefined,
      username: user.username || undefined,
      photo_url: user.photo_url || undefined,
      auth_date: Number(authDateStr),
      hash: hash,
    };
  } catch {
    return null;
  }
}

export const authApi = {
  async telegramStart(initData?: string, deviceId?: string): Promise<TelegramStartResponse> {
    const rawInitData = initData?.trim();
    const telegramPayload = rawInitData ? parseTelegramInitData(rawInitData) : null;

    const requestPayload: {
      initData?: string;
      telegram?: NonNullable<ReturnType<typeof parseTelegramInitData>>;
      deviceId: string;
    } = {
      deviceId: deviceId || getDeviceId(),
    };

    if (rawInitData) {
      requestPayload.initData = rawInitData;
    }
    if (telegramPayload) {
      requestPayload.telegram = telegramPayload;
    }

    // In local development without Telegram, support mock dev auth
    if (!rawInitData && process.env.NODE_ENV !== "production") {
      requestPayload.telegram = {
        id: 999999999,
        first_name: "Dev",
        last_name: "Player",
        username: "dev_player",
        photo_url: undefined,
        auth_date: Math.floor(Date.now() / 1000),
        hash: "dev_mock_hash",
      };
    }

    const { data } = await apiClient.post<TelegramStartResponse>("/auth/telegram/start", requestPayload);

    if (data.status === "authenticated" && data.accessToken && data.refreshToken) {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async requestTelegramOtp(ticket: string, phoneNumber: string): Promise<{ success?: boolean; message?: string }> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post("/auth/telegram/request-otp", {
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
    const { data } = await apiClient.post<AuthSuccessResponse>("/auth/telegram/complete", {
      ticket,
      phoneNumber: normalizedPhone,
      otp: otp.trim(),
      deviceId: deviceId || getDeviceId(),
    });

    if (data.accessToken && data.refreshToken) {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async login(credentials: LoginCredentials): Promise<AuthSuccessResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const { data } = await apiClient.post<AuthSuccessResponse>("/auth/login", {
      phoneNumber,
      password: credentials.password,
      deviceId: credentials.deviceId || getDeviceId(),
    });

    if (data.accessToken && data.refreshToken) {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async requestRegisterOtp(phoneNumber: string): Promise<{ success?: boolean; message?: string }> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post("/auth/request-register-otp", {
      phoneNumber: normalizedPhone,
    });
    return data;
  },

  async register(credentials: RegisterCredentials): Promise<AuthSuccessResponse> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const { data } = await apiClient.post<AuthSuccessResponse>("/auth/register", {
      fullName: credentials.fullName.trim(),
      phoneNumber,
      password: credentials.password,
      otp: credentials.otp.trim(),
      deviceId: credentials.deviceId || getDeviceId(),
    });

    if (data.accessToken && data.refreshToken) {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async requestPasswordResetOtp(phoneNumber: string): Promise<{ success?: boolean; message?: string }> {
    const normalizedPhone = normalizeEthiopianPhone(phoneNumber);
    const { data } = await apiClient.post("/auth/request-password-reset-otp", {
      phoneNumber: normalizedPhone,
    });
    return data;
  },

  async resetPassword(credentials: ResetPasswordCredentials): Promise<{ success?: boolean; message?: string }> {
    const phoneNumber = normalizeEthiopianPhone(credentials.phoneNumber);
    const { data } = await apiClient.post("/auth/reset-password", {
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

  async changePassword(currentPassword: string, newPassword: string): Promise<{ success?: boolean; message?: string }> {
    const refreshToken = tokenStorage.getRefreshToken() || undefined;
    const { data } = await apiClient.post("/auth/change-password", {
      currentPassword,
      newPassword,
      refreshToken,
    });
    return data;
  },

  async requestSetPasswordOtp(): Promise<{ success?: boolean; message?: string }> {
    const { data } = await apiClient.post("/auth/request-set-password-otp", {});
    return data;
  },

  async setPassword(otp: string, newPassword: string): Promise<{ success?: boolean; message?: string }> {
    const refreshToken = tokenStorage.getRefreshToken() || undefined;
    const { data } = await apiClient.post("/auth/set-password", {
      otp: otp.trim(),
      newPassword,
      refreshToken,
    });
    return data;
  },

  async getSessions(): Promise<AuthSession[]> {
    const refreshToken = tokenStorage.getRefreshToken() || "";
    const { data } = await apiClient.get<AuthSession[]>("/auth/sessions", {
      params: { refreshToken, deviceId: getDeviceId() },
    });
    return Array.isArray(data) ? data : [];
  },

  async logout(): Promise<void> {
    const refreshToken = tokenStorage.getRefreshToken();
    if (refreshToken) {
      try {
        await apiClient.post("/auth/logout", {
          refreshToken,
          deviceId: getDeviceId(),
        });
      } catch {
        // Silently continue clearing client state even if network call fails
      }
    }
    tokenStorage.setSignedOut(true);
  },
};

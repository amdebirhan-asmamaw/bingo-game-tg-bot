import { apiClient } from "@/lib/http/api-client";
import { TelegramStartResponse, User } from "./auth.types";
import { tokenStorage } from "@/lib/auth/token-storage";

export function parseTelegramInitData(initData: string) {
  const params = new URLSearchParams(initData);
  const userJson = params.get("user");
  const authDateStr = params.get("auth_date");
  const hash = params.get("hash");

  if (!userJson || !authDateStr || !hash) {
    return null;
  }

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
}

export const authApi = {
  async telegramStart(initData: string, deviceId?: string): Promise<TelegramStartResponse> {
    const telegramPayload = parseTelegramInitData(initData);

    const { data } = await apiClient.post<TelegramStartResponse>("/auth/telegram/start", {
      telegram: telegramPayload || {
        id: 999999999,
        auth_date: Math.floor(Date.now() / 1000),
        hash: "dev_mock_hash",
      },
      deviceId: deviceId || "telegram-miniapp",
    });

    if (data.status === "authenticated") {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async requestTelegramOtp(ticket: string, phoneNumber: string): Promise<{ success: boolean; message: string }> {
    const { data } = await apiClient.post("/auth/telegram/request-otp", {
      ticket,
      phoneNumber,
    });
    return data;
  },

  async completeTelegramAuth(
    ticket: string,
    phoneNumber: string,
    otp: string,
    deviceId?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: User }> {
    const { data } = await apiClient.post("/auth/telegram/complete", {
      ticket,
      phoneNumber,
      otp,
      deviceId: deviceId || "telegram-miniapp",
    });

    if (data.accessToken && data.refreshToken) {
      tokenStorage.setTokens(data.accessToken, data.refreshToken);
    }

    return data;
  },

  async getMe(): Promise<User> {
    const { data } = await apiClient.get<User>("/auth/me");
    return data;
  },

  logout(): void {
    tokenStorage.clearTokens();
  },
};

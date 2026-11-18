import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { appConfig } from "@/config/app-config";
import { tokenStorage } from "@/lib/auth/token-storage";
import { getDeviceId } from "@/lib/auth/device-id";
import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";

export const apiClient = axios.create({
  baseURL: appConfig.apiUrl,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: Error | null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

/**
 * Checks whether Telegram initData was generated within a safe bounded freshness window.
 * Default max age: 2 hours (7200s) to balance session continuity with replay defense.
 */
function isTelegramInitDataFresh(initData: string, maxAgeSeconds = 7200): boolean {
  try {
    const params = new URLSearchParams(initData);
    const authDateStr = params.get("auth_date");
    if (!authDateStr) return false;
    const authDate = Number(authDateStr);
    if (Number.isNaN(authDate)) return false;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return nowSeconds - authDate <= maxAgeSeconds;
  } catch {
    return false;
  }
}

/**
 * Proactive refresh timer: schedules a token refresh 60 seconds before JWT expiration,
 * avoiding mid-game 401s during live ball calls.
 */
let proactiveRefreshTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleProactiveRefresh(accessToken: string): void {
  if (proactiveRefreshTimer) {
    clearTimeout(proactiveRefreshTimer);
    proactiveRefreshTimer = null;
  }

  if (typeof window === "undefined" || !accessToken) return;

  try {
    const parts = accessToken.split(".");
    if (parts.length < 2) return;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    const payload = JSON.parse(jsonPayload);
    if (!payload.exp) return;

    const expiresAtMs = payload.exp * 1000;
    // Refresh 60 seconds before expiration, with a minimum 10-second guard
    const msUntilRefresh = Math.max(10_000, expiresAtMs - Date.now() - 60_000);

    proactiveRefreshTimer = setTimeout(async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken || isRefreshing) return;

      try {
        const { data } = await axios.post(`${appConfig.apiUrl}/auth/refresh`, {
          refreshToken,
          deviceId: getDeviceId(),
        });
        const newAccessToken = data.accessToken || data.data?.accessToken;
        const newRefreshToken = data.refreshToken || data.data?.refreshToken;
        if (newAccessToken) {
          tokenStorage.setAccessToken(newAccessToken);
        }
        if (newRefreshToken) {
          tokenStorage.setRefreshToken(newRefreshToken);
        }
      } catch (err) {
        console.warn("[ApiClient] Proactive token refresh failed; will rely on reactive 401 fallback", err);
      }
    }, msUntilRefresh);
  } catch {
    // Ignore payload parse errors
  }
}

// Hook proactive refresh scheduler into tokenStorage updates
tokenStorage.onTokenChange((token) => {
  if (token) {
    scheduleProactiveRefresh(token);
  } else if (proactiveRefreshTimer) {
    clearTimeout(proactiveRefreshTimer);
    proactiveRefreshTimer = null;
  }
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = tokenStorage.getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (originalRequest.url?.includes("/auth/refresh") || originalRequest.url?.includes("/auth/telegram")) {
        tokenStorage.clearTokens();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => apiClient(originalRequest))
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = tokenStorage.getRefreshToken();

      // Strategy 1: Attempt standard refresh token rotation with unique deviceId
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${appConfig.apiUrl}/auth/refresh`, {
            refreshToken,
            deviceId: getDeviceId(),
          });

          const newAccessToken = data.accessToken || data.data?.accessToken;
          const newRefreshToken = data.refreshToken || data.data?.refreshToken;

          if (newAccessToken) {
            tokenStorage.setAccessToken(newAccessToken);
          }
          if (newRefreshToken) {
            tokenStorage.setRefreshToken(newRefreshToken);
          }

          processQueue(null);
          isRefreshing = false;
          return apiClient(originalRequest);
        } catch {
          // If refresh token fails (e.g. expired or rotated), fallback to fresh Telegram initData
        }
      }

      // Strategy 2: Silent Telegram re-authentication using bounded fresh initData
      const initData = getTelegramInitData();
      if (initData && initData.length > 0 && isTelegramInitDataFresh(initData)) {
        try {
          const { data } = await axios.post(`${appConfig.apiUrl}/auth/telegram/start`, {
            initData,
            deviceId: getDeviceId(),
          });

          const tokenPair = data.tokens || data.data || data;
          const newAccessToken = tokenPair.accessToken;
          const newRefreshToken = tokenPair.refreshToken;

          if (data.status === "authenticated" && newAccessToken) {
            tokenStorage.setAccessToken(newAccessToken);
            if (newRefreshToken) {
              tokenStorage.setRefreshToken(newRefreshToken);
            }
            processQueue(null);
            isRefreshing = false;
            return apiClient(originalRequest);
          }
        } catch (silentErr) {
          processQueue(silentErr as Error);
          tokenStorage.clearTokens();
          isRefreshing = false;
          return Promise.reject(silentErr);
        }
      }

      tokenStorage.clearTokens();
      isRefreshing = false;
      processQueue(error);
      return Promise.reject(error);
    }

    return Promise.reject(error);
  },
);

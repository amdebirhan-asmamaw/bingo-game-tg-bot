import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { appConfig } from "@/config/app-config";
import { tokenStorage } from "@/lib/auth/token-storage";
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

      // Strategy 1: Attempt standard refresh token rotation
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${appConfig.apiUrl}/auth/refresh`, {
            refreshToken,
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
          return apiClient(originalRequest);
        } catch {
          // If refresh token fails, fallback to Telegram initData re-auth below
        }
      }

      // Strategy 2: Silent Telegram re-authentication using active initData
      const initData = getTelegramInitData();
      if (initData && initData.length > 0) {
        try {
          const { data } = await axios.post(`${appConfig.apiUrl}/auth/telegram/start`, {
            initData,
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

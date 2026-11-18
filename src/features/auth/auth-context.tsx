"use client";

import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
} from "react";
import {
  AuthContextValue,
  AuthModalMode,
} from "./auth.types";
import {
  authKeys,
  useCurrentUser,
  useTelegramAuthMutation,
  useLogoutMutation,
} from "./auth.queries";
import { tokenStorage } from "@/lib/auth/token-storage";
import { getDeviceId } from "@/lib/auth/device-id";
import { useTma } from "@/lib/telegram/tma-provider";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { appConfig } from "@/config/app-config";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { initData, isReady, isMock, isTma } = useTma();

  // Reactive access token state bound to tokenStorage listeners
  const [accessToken, setAccessToken] = useState<string | null>(() => tokenStorage.getAccessToken());

  useEffect(() => {
    return tokenStorage.onTokenChange((newToken) => {
      setAccessToken(newToken);
    });
  }, []);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("guest_prompt");
  const [pendingPhoneTicket, setPendingPhoneTicket] = useState<string | null>(null);

  // Synchronously initialize session restoration state to avoid flashing guest UI on page reload
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => {
    return Boolean(
      typeof window !== "undefined" &&
      tokenStorage.getRefreshToken() &&
      !tokenStorage.isSignedOut() &&
      !tokenStorage.getAccessToken(),
    );
  });

  const pendingActionRef = useRef<(() => void) | null>(null);
  const authAttemptedRef = useRef(false);

  // useCurrentUser is reactive to accessToken updates
  const { data: user, isLoading: isUserLoading, refetch: refetchUser } = useCurrentUser(accessToken);
  const telegramAuthMutation = useTelegramAuthMutation();
  const logoutMutation = useLogoutMutation();

  const hasToken = Boolean(accessToken || tokenStorage.getAccessToken());
  const hasSavedSession = Boolean(tokenStorage.getRefreshToken() && !tokenStorage.isSignedOut());
  const isAuthenticated = Boolean(hasToken && user);

  // True whenever credentials exist and profile is still being verified
  const isLoading =
    !isReady ||
    isRestoringSession ||
    (hasSavedSession && !user) ||
    (Boolean(hasToken) && isUserLoading && !user) ||
    (telegramAuthMutation.isPending && !hasToken);

  // Initial session restoration / silent Telegram authentication
  useEffect(() => {
    if (!isReady || authAttemptedRef.current) return;

    // Respect explicit user logout: do not silently auto-log back in
    if (tokenStorage.isSignedOut()) {
      authAttemptedRef.current = true;
      setIsRestoringSession(false);
      return;
    }

    const savedRefreshToken = tokenStorage.getRefreshToken();

    // Strategy A: If we have a persisted refresh token, restore access token into memory
    if (savedRefreshToken && !tokenStorage.getAccessToken()) {
      authAttemptedRef.current = true;
      setIsRestoringSession(true);
      axios
        .post(`${appConfig.apiUrl}/auth/refresh`, {
          refreshToken: savedRefreshToken,
          deviceId: getDeviceId(),
        })
        .then(({ data }) => {
          const newAccess = data.accessToken || data.data?.accessToken;
          const newRefresh = data.refreshToken || data.data?.refreshToken;
          const userData = data.user || data.data?.user;

          if (userData) {
            queryClient.setQueryData(authKeys.currentUser(), userData);
          }
          if (newAccess) tokenStorage.setAccessToken(newAccess);
          if (newRefresh) tokenStorage.setRefreshToken(newRefresh);
          refetchUser();
        })
        .catch(() => {
          // If refresh token fails, fallback to fresh Telegram initData below
          tokenStorage.clearTokens();
          if (initData || isMock) {
            telegramAuthMutation.mutate(initData, {
              onSuccess: (data) => {
                if (data.status === "needs_phone") {
                  setPendingPhoneTicket(data.ticket);
                  setAuthModalMode("link_phone");
                  setAuthModalOpen(true);
                } else if (data.status === "authenticated") {
                  if (data.user) {
                    queryClient.setQueryData(authKeys.currentUser(), data.user);
                  }
                  refetchUser();
                }
              },
            });
          }
        })
        .finally(() => {
          setIsRestoringSession(false);
        });
      return;
    }

    // Strategy B: If no saved tokens, perform silent Telegram authentication
    if ((initData || isMock) && !tokenStorage.getAccessToken()) {
      authAttemptedRef.current = true;
      telegramAuthMutation.mutate(initData, {
        onSuccess: (data) => {
          if (data.status === "needs_phone") {
            setPendingPhoneTicket(data.ticket);
            setAuthModalMode("link_phone");
            setAuthModalOpen(true);
          } else if (data.status === "authenticated") {
            if (data.user) {
              queryClient.setQueryData(authKeys.currentUser(), data.user);
            }
            refetchUser();
            if (pendingActionRef.current) {
              const action = pendingActionRef.current;
              pendingActionRef.current = null;
              action();
            }
          }
        },
        onError: () => {
          // Silent auth failure: remain in guest mode
        },
      });
    }
  }, [isReady, initData, isMock, refetchUser, telegramAuthMutation, queryClient]);

  // Execute queued non-financial action when user becomes authenticated
  useEffect(() => {
    if (isAuthenticated && pendingActionRef.current) {
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      try {
        action();
      } catch (err) {
        console.error("[AuthProvider] Error running queued action:", err);
      }
    }
  }, [isAuthenticated]);

  const openAuthModal = useCallback((mode: AuthModalMode = "guest_prompt", ticket: string | null = null) => {
    // Explicit user action clears signed-out suppression
    tokenStorage.clearSignedOut();
    if (ticket) {
      setPendingPhoneTicket(ticket);
    }
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    pendingActionRef.current = null;
  }, []);

  const requireAuth = useCallback(
    (onAuthorized: () => void, promptMode: AuthModalMode = "guest_prompt") => {
      if (isAuthenticated) {
        onAuthorized();
        return;
      }
      pendingActionRef.current = onAuthorized;
      openAuthModal(promptMode);
    },
    [isAuthenticated, openAuthModal],
  );

  const logout = useCallback(async () => {
    try {
      tokenStorage.setSignedOut(true);
      await logoutMutation.mutateAsync();
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.removeQueries({ queryKey: authKeys.all });
      const logoutMsg = t("loggedOut") || "Logged out successfully";
      toast.success(logoutMsg);
    } catch {
      tokenStorage.setSignedOut(true);
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.removeQueries({ queryKey: authKeys.all });
    }
  }, [logoutMutation, t, queryClient]);

  const value: AuthContextValue = {
    user: user || null,
    isLoading,
    isAuthenticated,
    isTelegramUser: Boolean(user?.telegramId || isTma),
    authModalOpen,
    authModalMode,
    pendingPhoneTicket,
    openAuthModal,
    closeAuthModal,
    requireAuth,
    logout,
    refetchUser: async () => {
      await refetchUser();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

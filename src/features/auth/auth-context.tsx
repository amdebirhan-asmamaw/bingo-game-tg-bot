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
  useCurrentUser,
  useTelegramAuthMutation,
  useLogoutMutation,
} from "./auth.queries";
import { tokenStorage } from "@/lib/auth/token-storage";
import { useTma } from "@/lib/telegram/tma-provider";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const { initData, isReady, isMock, isTma } = useTma();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("guest_prompt");
  const [pendingPhoneTicket, setPendingPhoneTicket] = useState<string | null>(null);

  const pendingActionRef = useRef<(() => void) | null>(null);
  const authAttemptedRef = useRef(false);

  const { data: user, isLoading: isUserLoading, refetch: refetchUser } = useCurrentUser();
  const telegramAuthMutation = useTelegramAuthMutation();
  const logoutMutation = useLogoutMutation();

  const hasToken = Boolean(tokenStorage.getAccessToken());
  const isAuthenticated = Boolean(hasToken && user);

  // Silent Telegram authentication attempt on initial load if token isn't already stored
  useEffect(() => {
    if (isReady && (initData || isMock) && !tokenStorage.getAccessToken() && !authAttemptedRef.current) {
      authAttemptedRef.current = true;
      telegramAuthMutation.mutate(initData, {
        onSuccess: (data) => {
          if (data.status === "needs_phone") {
            setPendingPhoneTicket(data.ticket);
            setAuthModalMode("link_phone");
            setAuthModalOpen(true);
          } else if (data.status === "authenticated") {
            refetchUser();
            if (pendingActionRef.current) {
              const action = pendingActionRef.current;
              pendingActionRef.current = null;
              action();
            }
          }
        },
        onError: () => {
          // Silent auth failure: keep guest mode
        },
      });
    }
  }, [isReady, initData, isMock, refetchUser, telegramAuthMutation]);

  // Execute queued action when user becomes authenticated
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
      await logoutMutation.mutateAsync();
      const logoutMsg = t("loggedOut") || "Logged out successfully";
      toast.success(logoutMsg);
    } catch {
      tokenStorage.clearTokens();
    }
  }, [logoutMutation, t]);

  const value: AuthContextValue = {
    user: user || null,
    isLoading: isUserLoading || (telegramAuthMutation.isPending && !hasToken),
    isAuthenticated,
    isTelegramUser: Boolean(user?.telegramId || isTma),
    authModalOpen,
    authModalMode,
    pendingPhoneTicket,
    openAuthModal,
    closeAuthModal,
    requireAuth,
    logout,
    refetchUser: async () => refetchUser(),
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

"use client";

import React, {
  createContext,
  useMemo,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
} from "react";
import { signOut, useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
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
import { authPreferences } from "@/lib/auth/auth-preferences";
import { registerSessionExpiredHandler } from "@/lib/http/api-client";
import { useTma } from "@/lib/telegram/tma-provider";

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { initData, isReady, isMock, isTma } = useTma();
  const { data: session, status, update: updateSession } = useSession();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("guest_prompt");
  const [pendingPhoneTicket, setPendingPhoneTicket] = useState<string | null>(null);

  const pendingActionRef = useRef<(() => void) | null>(null);
  const authAttemptedRef = useRef(false);
  const isHandlingExpiryRef = useRef(false);

  const {
    data: fetchedUser,
    isLoading: isUserLoading,
    refetch: refetchUser,
  } = useCurrentUser();

  const telegramAuthMutation = useTelegramAuthMutation();
  const logoutMutation = useLogoutMutation();

  // Remove any legacy localStorage tokens from older client builds
  useEffect(() => {
    authPreferences.clearLegacyLocalStorageTokens();
  }, []);

  // Register BFF 401 session expiration handler
  useEffect(() => {
    registerSessionExpiredHandler(() => {
      if (isHandlingExpiryRef.current) return;
      isHandlingExpiryRef.current = true;
      signOut({ redirect: false })
        .then(() => {
          queryClient.setQueryData(authKeys.currentUser(), null);
          queryClient.clear();
          const sessionExpiredMsg = "Session expired. Please sign in again.";
          toast.info(sessionExpiredMsg);
          setAuthModalMode("guest_prompt");
          setAuthModalOpen(true);
        })
        .finally(() => {
          isHandlingExpiryRef.current = false;
        });
    });

    return () => {
      registerSessionExpiredHandler(null);
    };
  }, [queryClient]);

  // If NextAuth JWT refresh failed on the server, reset client session cleanly
  useEffect(() => {
    if (session?.error === "RefreshAccessTokenError" && !isHandlingExpiryRef.current) {
      isHandlingExpiryRef.current = true;
      signOut({ redirect: false })
        .then(() => {
          queryClient.setQueryData(authKeys.currentUser(), null);
          queryClient.clear();
        })
        .finally(() => {
          isHandlingExpiryRef.current = false;
        });
    }
  }, [session?.error, queryClient]);

  // Silent Telegram authentication when NextAuth session is unauthenticated
  useEffect(() => {
    if (!isReady || status !== "unauthenticated" || authAttemptedRef.current) {
      return;
    }

    // Respect explicit user logout: do not silently auto-log back in
    if (authPreferences.isSignedOut()) {
      authAttemptedRef.current = true;
      return;
    }

    if (initData || isMock) {
      authAttemptedRef.current = true;
      telegramAuthMutation.mutate(initData, {
        onSuccess: async (data) => {
          if (data.status === "needs_phone") {
            setPendingPhoneTicket(data.ticket);
            setAuthModalMode("link_phone");
            setAuthModalOpen(true);
          } else if (data.status === "authenticated") {
            await updateSession();
            await refetchUser();
            if (pendingActionRef.current) {
              const action = pendingActionRef.current;
              pendingActionRef.current = null;
              action();
            }
          }
        },
        onError: () => {
          // Silent auth failure: stay in guest mode
        },
      });
    }
  }, [
    isReady,
    status,
    initData,
    isMock,
    telegramAuthMutation,
    updateSession,
    refetchUser,
  ]);

  const activeUser =
    status === "authenticated" && session?.authenticated && !session?.error
      ? fetchedUser ?? session.user ?? null
      : null;

  const isAuthenticated = Boolean(
    status === "authenticated" &&
      session?.authenticated &&
      !session?.error &&
      activeUser,
  );

  const isLoading =
    !isReady ||
    status === "loading" ||
    (telegramAuthMutation.isPending && status === "unauthenticated") ||
    (status === "authenticated" &&
      Boolean(session?.authenticated) &&
      isUserLoading &&
      !activeUser);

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

  const openAuthModal = useCallback(
    (mode: AuthModalMode = "guest_prompt", ticket: string | null = null) => {
      authPreferences.setSignedOut(false);
      if (ticket) {
        setPendingPhoneTicket(ticket);
      }
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    [],
  );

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
      authPreferences.setSignedOut(true);
      await signOut({ redirect: false });
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.clear();
    }
  }, [logoutMutation, t, queryClient]);

  const handleRefetchUser = useCallback(async () => {
    await updateSession();
    return refetchUser();
  }, [updateSession, refetchUser]);

  const value: AuthContextValue = useMemo(
    () => ({
      user: activeUser,
      isLoading,
      isAuthenticated,
      isTelegramUser: Boolean(activeUser?.telegramId || isTma),
      authModalOpen,
      authModalMode,
      pendingPhoneTicket,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      logout,
      refetchUser: handleRefetchUser,
    }),
    [
      activeUser,
      isLoading,
      isAuthenticated,
      isTma,
      authModalOpen,
      authModalMode,
      pendingPhoneTicket,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      logout,
      handleRefetchUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

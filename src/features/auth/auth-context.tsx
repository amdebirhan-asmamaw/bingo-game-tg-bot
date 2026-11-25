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
  AccountBanState,
  AuthContextValue,
  AuthModalMode,
  User,
} from "./auth.types";
import { AccountBlockedAuthError } from "./auth.api";
import {
  authKeys,
  useCurrentUser,
  useTelegramAuthMutation,
  useLogoutMutation,
} from "./auth.queries";
import { authPreferences } from "@/lib/auth/auth-preferences";
import {
  registerAccountBlockedHandler,
  registerSessionExpiredHandler,
} from "@/lib/http/api-client";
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
  const [pendingPhoneInitial, setPendingPhoneInitial] = useState<string | null>(null);
  const [accountBan, setAccountBan] = useState<AccountBanState | null>(null);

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

  const reportAccountBlocked = useCallback(
    (reason?: string | null) => {
      setAccountBan({
        isBanned: true,
        reason: reason || undefined,
      });
      setAuthModalOpen(false);
      // Clear local session without forcing signOut toast
      void signOut({ redirect: false }).finally(() => {
        queryClient.setQueryData(authKeys.currentUser(), null);
        queryClient.clear();
      });
    },
    [queryClient],
  );

  const acknowledgeAccountBan = useCallback(async () => {
    authPreferences.setSignedOut(true);
    setAccountBan(null);
    try {
      await signOut({ redirect: false });
    } finally {
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.clear();
    }
  }, [queryClient]);

  // Register BFF 401 session expiration & 403 USER_BLOCKED handlers
  useEffect(() => {
    registerSessionExpiredHandler(() => {
      if (isHandlingExpiryRef.current) return;
      isHandlingExpiryRef.current = true;
      signOut({ redirect: false })
        .then(() => {
          queryClient.setQueryData(authKeys.currentUser(), null);
          queryClient.clear();
          toast.info(t("sessionExpired"));
          setAuthModalMode("guest_prompt");
          setAuthModalOpen(true);
        })
        .finally(() => {
          isHandlingExpiryRef.current = false;
        });
    });

    registerAccountBlockedHandler((reason) => {
      reportAccountBlocked(reason);
    });

    return () => {
      registerSessionExpiredHandler(null);
      registerAccountBlockedHandler(null);
    };
  }, [queryClient, reportAccountBlocked, t]);

  // If NextAuth JWT refresh failed on the server, reset client session cleanly
  useEffect(() => {
    if (session?.error === "UserBlockedError") {
      reportAccountBlocked(session.blockedReason);
      return;
    }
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
  }, [session?.error, session?.blockedReason, queryClient, reportAccountBlocked]);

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
            setPendingPhoneInitial(null);
            setAuthModalMode("link_phone");
            setAuthModalOpen(true);
          } else if (data.status === "authenticated") {
            await updateSession({ user: data.user });
            await refetchUser();
            if (data.welcomeBonusCartelasAwarded && data.welcomeBonusCartelasAwarded > 0) {
              toast.success(
                t("welcomeBonusAwardedToast", { count: data.welcomeBonusCartelasAwarded }),
              );
            }
            if (pendingActionRef.current) {
              const action = pendingActionRef.current;
              pendingActionRef.current = null;
              action();
            }
          }
        },
        onError: (err) => {
          if (err instanceof AccountBlockedAuthError) {
            reportAccountBlocked(err.reason);
          }
          // Otherwise stay in guest mode silently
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
    reportAccountBlocked,
    t,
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
    (
      mode: AuthModalMode = "guest_prompt",
      ticket: string | null = null,
      initialPhone: string | null = null,
    ) => {
      authPreferences.setSignedOut(false);
      if (ticket !== null) {
        setPendingPhoneTicket(ticket);
      }
      setPendingPhoneInitial(initialPhone);
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    [],
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setPendingPhoneInitial(null);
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

  const handleRefetchUser = useCallback(
    async (updatedUser?: User | null) => {
      if (updatedUser) {
        await updateSession({ user: updatedUser });
        queryClient.setQueryData(authKeys.currentUser(), updatedUser);
        return updatedUser;
      }
      const res = await refetchUser();
      if (res.data) {
        await updateSession({ user: res.data });
      }
      return res;
    },
    [updateSession, refetchUser, queryClient],
  );

  const value: AuthContextValue = useMemo(
    () => ({
      user: activeUser,
      isLoading,
      isAuthenticated,
      isTelegramUser: Boolean(activeUser?.telegramId || isTma),
      authModalOpen,
      authModalMode,
      pendingPhoneTicket,
      pendingPhoneInitial,
      accountBan,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      reportAccountBlocked,
      acknowledgeAccountBan,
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
      pendingPhoneInitial,
      accountBan,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      reportAccountBlocked,
      acknowledgeAccountBan,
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

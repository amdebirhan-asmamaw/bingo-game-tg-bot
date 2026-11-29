"use client";

import React, {
  createContext,
  useMemo,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
  useLayoutEffect,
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
import { AUTH_ERROR, AuthFlowError } from "@/lib/auth/auth-errors";
import { authPreferences } from "@/lib/auth/auth-preferences";
import {
  registerBlockedUserHandler,
  registerSessionExpiredHandler,
} from "@/lib/http/api-client";
import { socketService } from "@/lib/socket/socket-service";
import { useTma } from "@/lib/telegram/tma-provider";
import { getWelcomeBonusDeniedMessage } from "./auth-errors";
import { SessionExpiryCoordinator } from "./session-expiry-guard";
import { releaseClaimStores } from "@/features/claims/claim-store";

const AuthContext = createContext<AuthContextValue | null>(null);

export type TelegramConnectOutcome = "authenticated" | "needs_phone" | "blocked" | "failed";

function isTelegramInitDataFreshClient(initData: string, maxAgeSeconds = 86400): boolean {
  try {
    const params = new URLSearchParams(initData.trim());
    const authDateStr = params.get("auth_date");
    if (!authDateStr) return false;
    const authDate = Number(authDateStr);
    if (Number.isNaN(authDate)) return false;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return authDate <= nowSeconds + 300 && nowSeconds - authDate <= maxAgeSeconds;
  } catch {
    return false;
  }
}

function notifyWelcomeBonus(
  userId: string,
  awarded?: number,
  deniedReason?: string | null,
): void {
  if (typeof window === "undefined") return;
  const noticeKey = `fb_welcome_notice:${userId}`;
  if (window.sessionStorage.getItem(noticeKey)) return;

  if (awarded && awarded > 0) {
    window.sessionStorage.setItem(noticeKey, "1");
    const welcomeMsg = `Welcome! Awarded ${awarded} Free Cartelas!`;
    toast.success(welcomeMsg);
  } else {
    const deniedMsg = getWelcomeBonusDeniedMessage(deniedReason);
    if (deniedMsg) {
      window.sessionStorage.setItem(noticeKey, "1");
      toast.info(deniedMsg);
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { initData, isReady, isTma, user: tgUser } = useTma();
  const telegramUserId = tgUser?.id ?? null;
  const { data: session, status, update: updateSession } = useSession();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("guest_prompt");
  const [pendingPhoneTicket, setPendingPhoneTicket] = useState<string | null>(null);
  const [pendingPhoneExpiresAt, setPendingPhoneExpiresAt] = useState<string | null>(null);
  const [isConnectingTelegram, setIsConnectingTelegram] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  /** In-flight `telegram/start`: every caller shares it (no parallel tickets). */
  const connectInFlightRef = useRef<Promise<TelegramConnectOutcome> | null>(null);
  const [expiryCoordinator] = useState(() => new SessionExpiryCoordinator());

  const pendingActionRef = useRef<(() => void) | null>(null);
  const authAttemptedRef = useRef(false);
  const hasActiveSessionRef = useRef(false);
  const sessionErrorRef = useRef<string | undefined>(undefined);
  const isBlockedRef = useRef(false);
  const initDataRef = useRef(initData);

  const {
    data: fetchedUser,
    isLoading: isUserLoading,
    refetch: refetchUser,
  } = useCurrentUser();

  const telegramAuthMutation = useTelegramAuthMutation();
  const logoutMutation = useLogoutMutation();
  const telegramAuthMutationRef = useRef(telegramAuthMutation);

  const isSessionValidNow = Boolean(
    status === "authenticated" && session?.authenticated && !session?.error,
  );

  useLayoutEffect(() => {
    const hadValidSession = hasActiveSessionRef.current;
    hasActiveSessionRef.current = isSessionValidNow;
    sessionErrorRef.current = session?.error;
    isBlockedRef.current =
      (fetchedUser?.status ?? session?.user?.status) === "BLOCKED";
    if (isSessionValidNow && !hadValidSession) {
      expiryCoordinator.reset();
    }
  }, [
    isSessionValidNow,
    session?.error,
    fetchedUser?.status,
    session?.user?.status,
    expiryCoordinator,
  ]);

  useEffect(() => {
    initDataRef.current = initData;
  }, [initData]);

  const telegramUserIdRef = useRef(telegramUserId);
  useEffect(() => {
    telegramUserIdRef.current = telegramUserId;
  }, [telegramUserId]);

  /**
   * The ONLY place that calls `telegram/start` (silent sign-in, session recovery and
   * the "Connect with Telegram" buttons). Concurrent callers share one request, so a
   * single challenge ticket is created.
   * - linked account → signed in;
   * - not linked → guest + the "share your Telegram number" step;
   * - blocked → ban screen; other failures → guest (silent) or a toast.
   */
  const connectWithTelegram = useCallback(
    (options?: { silent?: boolean }): Promise<TelegramConnectOutcome> => {
      if (connectInFlightRef.current) return connectInFlightRef.current;
      const currentInitData = initDataRef.current;
      if (!currentInitData) return Promise.resolve("failed");

      const run = async (): Promise<TelegramConnectOutcome> => {
        setIsConnectingTelegram(true);
        try {
          const result = await telegramAuthMutationRef.current.mutateAsync(currentInitData);
          if (result.status === "needs_phone") {
            setPendingPhoneTicket(result.ticket);
            setPendingPhoneExpiresAt(result.expiresAt || null);
            setAuthModalMode("link_phone");
            setAuthModalOpen(true);
            return "needs_phone";
          }
          setBlockedReason(null);
          expiryCoordinator.reset();
          await updateSession();
          await refetchUser();
          notifyWelcomeBonus(
            result.user.id,
            result.welcomeBonusCartelasAwarded,
            result.welcomeBonusDeniedReason,
          );
          return "authenticated";
        } catch (err) {
          if (err instanceof AuthFlowError && err.code === AUTH_ERROR.USER_BLOCKED) {
            isBlockedRef.current = true;
            setBlockedReason(err.args[0] || err.message);
            return "blocked";
          }
          if (!options?.silent) {
            toast.error(
              err instanceof AuthFlowError && err.code === AUTH_ERROR.UNAVAILABLE
                ? t("auth.serverUnavailable")
                : err instanceof Error && err.message
                  ? err.message
                  : t("auth.telegramConnectFailed"),
              { id: "telegram-connect-failed" },
            );
          }
          return "failed";
        } finally {
          setIsConnectingTelegram(false);
          connectInFlightRef.current = null;
        }
      };

      const promise = run();
      connectInFlightRef.current = promise;
      return promise;
    },
    [expiryCoordinator, updateSession, refetchUser, t],
  );
  const connectRef = useRef(connectWithTelegram);
  useEffect(() => {
    connectRef.current = connectWithTelegram;
  }, [connectWithTelegram]);

  useEffect(() => {
    telegramAuthMutationRef.current = telegramAuthMutation;
  }, [telegramAuthMutation]);

  // Remove any legacy localStorage tokens from older client builds
  useEffect(() => {
    authPreferences.clearLegacyLocalStorageTokens();
  }, []);

  const handleSessionInvalidation = useCallback(
    async (promptOnGuestFallback: boolean) => {
      const hasSessionToClear =
        hasActiveSessionRef.current ||
        sessionErrorRef.current === "RefreshAccessTokenError";
      if (!expiryCoordinator.tryBegin(hasSessionToClear)) {
        return;
      }

      hasActiveSessionRef.current = false;
      socketService.setAuthContext(false);
      releaseClaimStores(null);

      try {
        await queryClient.cancelQueries();
        await signOut({ redirect: false });
        queryClient.setQueryData(authKeys.currentUser(), null);
        queryClient.clear();

        // Inside Telegram WebApp, seamlessly re-authenticate only when initData is fresh,
        // the user has not signed out, and the account is not blocked.
        const currentInitData = initDataRef.current;
        if (
          currentInitData &&
          isTelegramInitDataFreshClient(currentInitData, 86400) &&
          !authPreferences.isSignedOut(telegramUserIdRef.current) &&
          !isBlockedRef.current
        ) {
          authAttemptedRef.current = true;
          const outcome = await connectRef.current({ silent: true });
          if (outcome !== "failed") return;
        }

        if (promptOnGuestFallback) {
          const sessionExpiredMsg =
            t("sessionExpired") || "Session expired. Please sign in again.";
          toast.info(sessionExpiredMsg, { id: "auth-session-expired" });
          setAuthModalMode("guest_prompt");
          setAuthModalOpen(true);
        }
      } finally {
        expiryCoordinator.finish();
      }
    },
    [expiryCoordinator, queryClient, t],
  );

  // Register BFF 401 session expiration & 403 USER_BLOCKED handlers
  useEffect(() => {
    registerSessionExpiredHandler(() => {
      void handleSessionInvalidation(true);
    });
    registerBlockedUserHandler(() => {
      isBlockedRef.current = true;
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    });

    return () => {
      registerSessionExpiredHandler(null);
      registerBlockedUserHandler(null);
    };
  }, [handleSessionInvalidation, queryClient]);

  // If NextAuth JWT refresh failed on the server, reset client session cleanly
  useEffect(() => {
    if (session?.error === "RefreshAccessTokenError") {
      void handleSessionInvalidation(false);
    }
  }, [session?.error, handleSessionInvalidation]);

  // Silent Telegram authentication when NextAuth session is unauthenticated
  useEffect(() => {
    if (!isReady || status !== "unauthenticated" || authAttemptedRef.current) {
      return;
    }

    // Respect an explicit logout by this Telegram account: no silent sign-in back.
    if (authPreferences.isSignedOut(telegramUserId)) {
      authAttemptedRef.current = true;
      return;
    }

    if (initData) {
      authAttemptedRef.current = true;
      void connectWithTelegram({ silent: true });
    }
  }, [isReady, status, initData, telegramUserId, connectWithTelegram]);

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
    (isConnectingTelegram && status === "unauthenticated") ||
    (status === "authenticated" &&
      Boolean(session?.authenticated) &&
      !session?.error &&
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
      if (ticket) {
        setPendingPhoneTicket(ticket);
      }
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    [],
  );

  /**
   * Close the auth modal. After a successful sign-in pass `keepPendingAction` so the
   * action queued by `requireAuth` still runs once the session is visible.
   */
  const closeAuthModal = useCallback((options?: { keepPendingAction?: boolean }) => {
    setAuthModalOpen(false);
    if (!options?.keepPendingAction) pendingActionRef.current = null;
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
    hasActiveSessionRef.current = false;
    socketService.setAuthContext(false);
    releaseClaimStores(null);
    await queryClient.cancelQueries();
    try {
      await logoutMutation.mutateAsync(telegramUserId);
      const logoutMsg = t("loggedOut") || "Logged out successfully";
      toast.success(logoutMsg);
    } catch {
      authPreferences.setSignedOut(true, telegramUserId);
      await signOut({ redirect: false });
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.clear();
    }
  }, [logoutMutation, t, queryClient, telegramUserId]);

  const handleRefetchUser = useCallback(async () => {
    expiryCoordinator.reset();
    await updateSession();
    return refetchUser();
  }, [expiryCoordinator, updateSession, refetchUser]);

  const value: AuthContextValue = useMemo(
    () => ({
      user: activeUser,
      isLoading,
      isAuthenticated,
      isTelegramUser: Boolean(activeUser?.telegramId || isTma),
      authModalOpen,
      authModalMode,
      pendingPhoneTicket,
      pendingPhoneExpiresAt,
      isConnectingTelegram,
      blockedReason,
      connectWithTelegram,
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
      pendingPhoneExpiresAt,
      isConnectingTelegram,
      blockedReason,
      connectWithTelegram,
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

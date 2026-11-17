"use client";

import React, { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import { Header } from "@/components/shared/header";
import { BottomNav } from "@/components/shared/bottom-nav";
import { useTma } from "@/lib/telegram/tma-provider";
import { useTelegramAuthMutation, PhoneLinkModal, useCurrentUser } from "@/features/auth";
import { tokenStorage } from "@/lib/auth/token-storage";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLocale } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { AccountBanOverlay } from "@/features/security/components/account-ban-overlay";
import { SystemBroadcastBanner } from "@/components/shared/system-broadcast-banner";
import { socketService } from "@/lib/socket/socket-service";

export function TmaLayoutClient({ children }: { children: React.ReactNode }) {
  const { initData, isReady, isMock, user: tgUser, startParam } = useTma();
  const [needsPhoneTicket, setNeedsPhoneTicket] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [realtimeBan, setRealtimeBan] = useState<{ isBanned: boolean; reason?: string } | null>(null);

  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const telegramAuthMutation = useTelegramAuthMutation();
  const { data: currentUser, refetch: refetchUser } = useCurrentUser();

  // Derived ban status: immediately reflects initial user profile without extra effect/render cycles
  const isInitialBlocked = currentUser?.status === "BLOCKED";
  const isBanned = realtimeBan !== null ? realtimeBan.isBanned : isInitialBlocked;
  const banReason =
    realtimeBan?.reason || (isInitialBlocked ? "Account is blocked by administrator." : undefined);

  const authAttemptedRef = React.useRef(false);
  const mutateRef = React.useRef(telegramAuthMutation.mutate);
  React.useEffect(() => {
    mutateRef.current = telegramAuthMutation.mutate;
  });

  // Listen to realtime account status changes (e.g. user banned or suspended)
  useEffect(() => {
    const unsub = socketService.on(
      "user:status_changed",
      (raw: unknown) => {
        const data = raw as { userId: string; status: string; reason?: string };
        if (currentUser && data.userId === currentUser.id) {
          if (data.status === "BLOCKED" || data.status === "BANNED" || data.status === "SUSPENDED") {
            setRealtimeBan({ isBanned: true, reason: data.reason });
          } else {
            setRealtimeBan({ isBanned: false });
          }
        }
      }
    );

    return () => {
      unsub();
    };
  }, [currentUser]);

  // Deep linking: Handle start_param room joins (e.g. join_<sessionId>)
  useEffect(() => {
    if (!isReady || !startParam) return;
    if (startParam.startsWith("join_")) {
      const targetSessionId = startParam.replace("join_", "");
      if (targetSessionId && !pathname.includes(`/play/${targetSessionId}`)) {
        router.push(`/play/${targetSessionId}`);
      }
    }
  }, [isReady, startParam, pathname, router]);

  // Automatic locale detection from Telegram language code
  useEffect(() => {
    if (!isReady || !tgUser?.language_code) return;
    if (typeof window === "undefined") return;

    const saved = localStorage.getItem("fb_locale_selected");
    if (!saved) {
      const code = tgUser.language_code.toLowerCase().slice(0, 2);
      if (code !== currentLocale && (routing.locales as readonly string[]).includes(code)) {
        localStorage.setItem("fb_locale_selected", code);
        router.replace(pathname, { locale: code as "en" | "am" | "om" | "ti" });
      }
    }
  }, [isReady, tgUser, currentLocale, pathname, router]);

  const runAuth = useCallback(() => {
    setAuthError(null);
    mutateRef.current(initData, {
      onSuccess: (data) => {
        if (data.status === "needs_phone") {
          setNeedsPhoneTicket(data.ticket);
        } else if (data.status === "authenticated") {
          refetchUser();
        }
      },
      onError: (err: unknown) => {
        const message =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Failed to authenticate with Telegram. Please check backend connection and retry.";
        setAuthError(message);
        toast.error(message);
      },
    });
  }, [initData, refetchUser]);

  useEffect(() => {
    if (isReady && (initData || isMock) && !tokenStorage.getAccessToken() && !authAttemptedRef.current) {
      authAttemptedRef.current = true;
      runAuth();
    }
  }, [isReady, initData, isMock, runAuth]);

  const handleRetry = () => {
    authAttemptedRef.current = false;
    runAuth();
  };

  // Dev bypass helper to immediately test screens in a normal desktop browser
  const handleDevBypass = () => {
    tokenStorage.setAccessToken("dev-mock-browser-token");
    setAuthError(null);
    window.location.reload();
  };

  const isAuthenticating = !isReady || (telegramAuthMutation.isPending && !currentUser);

  if (isAuthenticating) {
    return (
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center bg-background px-6 text-foreground shadow-2xl transition-colors">
        <div className="relative flex flex-col items-center">
          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-surface-raised p-2 shadow-2xl border border-border">
            <Image
              src="/app-logo.png"
              alt="Friends Bingo"
              width={96}
              height={96}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          <div className="mt-6 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
            <span className="text-sm font-semibold tracking-wide text-foreground">
              Connecting to Friends Bingo...
            </span>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Secure Telegram Session Verification
          </p>
        </div>
      </div>
    );
  }

  if (authError && !tokenStorage.getAccessToken() && !currentUser) {
    return (
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center bg-background p-6 text-foreground shadow-2xl transition-colors">
        <div className="w-full max-w-xs text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-2xl text-rose-500">
            ⚠️
          </div>
          <h2 className="text-base font-bold text-foreground">Authentication Failed</h2>
          <p className="mt-2 text-xs text-muted-foreground">{authError}</p>

          <Button
            onClick={handleRetry}
            disabled={telegramAuthMutation.isPending}
            className="mt-6 w-full rounded-xl bg-purple-700 font-semibold text-white hover:bg-purple-600"
          >
            {telegramAuthMutation.isPending ? "Connecting..." : "Retry Connection"}
          </Button>

          {/* Dev-only Mock bypass button */}
          {(isMock || process.env.NODE_ENV !== "production") && (
            <button
              type="button"
              onClick={handleDevBypass}
              className="mt-3 w-full rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-bold text-amber-600 dark:text-amber-300 hover:bg-amber-500/20"
            >
              🛠️ Dev Mode: Enter with Mock User
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col bg-background pb-20 text-foreground shadow-2xl transition-colors duration-200">
      <Header />
      <SystemBroadcastBanner />
      <main className="flex-1 px-4 py-4">{children}</main>
      <BottomNav />

      {/* Account Ban Modal Overlay */}
      <AccountBanOverlay isBanned={isBanned} reason={banReason} />

      {needsPhoneTicket && (
        <PhoneLinkModal
          ticket={needsPhoneTicket}
          onSuccess={() => {
            setNeedsPhoneTicket(null);
            refetchUser();
          }}
        />
      )}
    </div>
  );
}

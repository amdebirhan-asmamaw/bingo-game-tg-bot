"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { Header } from "@/components/shared/header";
import { BottomNav } from "@/components/shared/bottom-nav";
import { useTma } from "@/lib/telegram/tma-provider";
import dynamic from "next/dynamic";
import { AuthProvider, useAuth } from "@/features/auth/auth-context";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { AccountBanOverlay } from "@/features/security/components/account-ban-overlay";
import { BroadcastTopBanner, ForcedBroadcastOverlay } from "@/features/notifications";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { WalletRealtimeSync } from "@/features/wallet/wallet.queries";
import { RegistrationCashbackCelebrationOverlay } from "@/features/wallet";
import { GamesRealtimeSync } from "@/features/games/games.queries";
import { NotificationsRealtimeSync } from "@/features/notifications/notifications.queries";
import { SupportRealtimeSync } from "@/features/support/support.queries";
import { FeatureSettingsRealtimeSync } from "@/features/settings/settings.queries";

// Login / register / phone-link views (and the phone-number input) load only when opened.
const AuthModal = dynamic(
  () => import("@/features/auth/components/auth-modal").then((m) => m.AuthModal),
  { ssr: false },
);

function TmaInnerContent({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const { isReady, user: tgUser, startParam } = useTma();
  const {
    user: currentUser,
    isLoading: isAuthLoading,
    authModalOpen,
    accountBan,
    reportAccountBlocked,
    acknowledgeAccountBan,
  } = useAuth();
  const handledStartParamRef = useRef<string | null>(null);

  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const isBanned = Boolean(accountBan?.isBanned) || currentUser?.status === "BLOCKED";
  const banReason =
    accountBan?.reason ||
    (currentUser?.status === "BLOCKED" ? t("accountBlockedDefaultReason") : undefined);

  useEffect(() => {
    const unsubBlocked = socketService.on(SOCKET_EVENTS.USER_BLOCKED, (raw: unknown) => {
      const data = (Array.isArray(raw) ? raw[0] : raw) as { reason?: string } | null;
      reportAccountBlocked(data?.reason || t("accountBlockedDefaultReason"));
    });

    const unsubUnblocked = socketService.on(SOCKET_EVENTS.USER_UNBLOCKED, () => {
      void acknowledgeAccountBan();
    });

    return () => {
      unsubBlocked();
      unsubUnblocked();
    };
  }, [reportAccountBlocked, acknowledgeAccountBan, t]);

  // Deep linking: Handle start_param room joins (e.g. join_<sessionId>) ONCE per unique startParam
  useEffect(() => {
    if (!isReady || !startParam) return;
    if (handledStartParamRef.current === startParam) return;
    if (startParam.startsWith("join_")) {
      const targetSessionId = startParam.replace("join_", "").trim();
      handledStartParamRef.current = startParam;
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

  if (!isReady || (isAuthLoading && !currentUser)) {
    return (
      <div className="relative mx-auto flex min-h-tma w-full max-w-md flex-col items-center justify-center bg-background px-6 text-foreground shadow-2xl transition-colors">
        <div className="relative flex flex-col items-center">
          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface-raised p-2 shadow-2xl">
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
            <span className="h-2 w-2 animate-ping rounded-full bg-amber-500" />
            <span className="text-sm font-semibold tracking-wide text-foreground">
              {t("connectingTitle")}
            </span>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {t("connectingSubtitle")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex min-h-tma w-full max-w-md flex-col bg-background pb-20 text-foreground shadow-2xl transition-colors duration-200">
      <WalletRealtimeSync />
      <GamesRealtimeSync />
      <NotificationsRealtimeSync />
      <SupportRealtimeSync />
      <FeatureSettingsRealtimeSync />
      <Header />
      <BroadcastTopBanner />
      <main className="flex-1 px-4 py-4">{children}</main>
      <BottomNav />

      {/* Registration Cashback Reward Toast/Overlay */}
      <RegistrationCashbackCelebrationOverlay />

      {/* Forced Admin Broadcast Overlay */}
      <ForcedBroadcastOverlay />

      {/* Account Ban Modal Overlay */}
      <AccountBanOverlay
        isBanned={isBanned}
        reason={banReason}
        onAcknowledge={() => void acknowledgeAccountBan()}
      />

      {/* Unified Authentication & Phone Link Modal */}
      {authModalOpen ? <AuthModal /> : null}
    </div>
  );
}

export function TmaLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <TmaInnerContent>{children}</TmaInnerContent>
    </AuthProvider>
  );
}

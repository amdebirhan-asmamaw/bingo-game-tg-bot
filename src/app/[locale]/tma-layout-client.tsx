"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Header } from "@/components/shared/header";
import { BottomNav } from "@/components/shared/bottom-nav";
import { useTma } from "@/lib/telegram/tma-provider";
import dynamic from "next/dynamic";
import { AuthProvider, useAuth, useAuthModal } from "@/features/auth/auth-context";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, usePathname } from "@/i18n/navigation";
import { authKeys } from "@/features/auth/auth.queries";
import { BroadcastTopBanner } from "@/features/notifications/components/broadcast-top-banner";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { WalletRealtimeSync } from "@/features/wallet/wallet.queries";
import { GamesRealtimeSync } from "@/features/games/games.queries";
import { NotificationsRealtimeSync } from "@/features/notifications/notifications.queries";
import { FeatureSettingsRealtimeSync } from "@/features/settings/settings.queries";
import { SupportRealtimeSync } from "@/features/support/support.queries";
import { ReconnectResync } from "@/features/realtime/reconnect-resync";

// Rarely shown overlays: their code loads after first paint, not in the shell bundle.
const AccountBanOverlay = dynamic(
  () => import("@/features/security/components/account-ban-overlay").then((m) => m.AccountBanOverlay),
  { ssr: false },
);
const ForcedBroadcastOverlay = dynamic(
  () => import("@/features/notifications/components/forced-broadcast-overlay").then((m) => m.ForcedBroadcastOverlay),
  { ssr: false },
);
const CashbackCelebrationBanner = dynamic(
  () =>
    import("@/features/wallet/components/cashback-celebration-banner").then((m) => m.CashbackCelebrationBanner),
  { ssr: false },
);

// Login / register / phone-link views (and the phone-number input) load only when opened.
const AuthModal = dynamic(
  () => import("@/features/auth/components/auth-modal").then((m) => m.AuthModal),
  { ssr: false },
);

function TmaInnerContent({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { isReady, startParam } = useTma();
  const { user: currentUser, isLoading: isAuthLoading, blockedReason } = useAuth();
  const { authModalOpen } = useAuthModal();
  const [realtimeBan, setRealtimeBan] = useState<{ isBanned: boolean; reason?: string } | null>(
    null,
  );

  const router = useRouter();
  const pathname = usePathname();

  const currentUserId = currentUser?.id ?? null;
  // Blocked: the signed-in account's status, or a Telegram sign-in refused as blocked.
  const isInitialBlocked = currentUser?.status === "BLOCKED" || blockedReason != null;
  const isBanned = realtimeBan !== null ? realtimeBan.isBanned : isInitialBlocked;
  const banReason =
    realtimeBan?.reason ||
    (isInitialBlocked ? blockedReason || "Account is blocked by administrator." : undefined);

  useEffect(() => {
    const unsubBlocked = socketService.on(SOCKET_EVENTS.USER_BLOCKED, (raw: unknown) => {
      const data = raw as { reason?: string } | null;
      setRealtimeBan({
        isBanned: true,
        reason: data?.reason || "Account suspended by administrator.",
      });
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    });

    const unsubUnblocked = socketService.on(SOCKET_EVENTS.USER_UNBLOCKED, () => {
      setRealtimeBan({ isBanned: false });
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    });

    return () => {
      unsubBlocked();
      unsubUnblocked();
    };
  }, [queryClient, currentUserId]);

  const handledStartParamRef = useRef<string | null>(null);

  // Deep linking: Handle start_param targets (join_<sessionId>, big_game, wallet, support)
  useEffect(() => {
    if (!isReady || !startParam || handledStartParamRef.current === startParam) return;
    handledStartParamRef.current = startParam;

    if (startParam.startsWith("join_")) {
      const targetSessionId = startParam.replace("join_", "");
      if (targetSessionId && !pathname.includes(`/play/${targetSessionId}`)) {
        router.push(`/play/${targetSessionId}`);
      }
    } else if (startParam === "big_game" || startParam === "biggame") {
      if (!pathname.includes("/play/big-game")) {
        router.push("/play/big-game");
      }
    } else if (startParam === "wallet" && !pathname.startsWith("/wallet")) {
      router.push("/wallet");
    } else if (startParam === "support" && !pathname.startsWith("/support")) {
      router.push("/support");
    }
  }, [isReady, startParam, pathname, router]);

  if (!isReady || (isAuthLoading && !currentUser)) {
    return (
      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center bg-background px-6 text-foreground shadow-2xl transition-colors">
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
              Connecting to Friends Bingo...
            </span>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Secure Session Verification
          </p>
        </div>
      </div>
    );
  }

  const isArenaRoute = pathname === "/" || pathname === "/play" || pathname.startsWith("/play/");

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col bg-background pb-16 text-foreground shadow-2xl transition-colors duration-200">
      <WalletRealtimeSync />
      <GamesRealtimeSync />
      <NotificationsRealtimeSync />
      <FeatureSettingsRealtimeSync />
      <SupportRealtimeSync />
      <ReconnectResync />
      <Header />
      <CashbackCelebrationBanner />
      <BroadcastTopBanner />
      <main className={isArenaRoute ? "flex-1 px-2.5 py-2" : "flex-1 px-3.5 py-3"}>{children}</main>
      <BottomNav />

      {/* Forced Admin Broadcast Overlay */}
      <ForcedBroadcastOverlay />

      {/* Account Ban Modal Overlay */}
      {isBanned ? <AccountBanOverlay isBanned reason={banReason} /> : null}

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

"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Header } from "@/components/shared/header";
import { BottomNav } from "@/components/shared/bottom-nav";
import { useTma } from "@/lib/telegram/tma-provider";
import { AuthProvider, useAuth, AuthModal } from "@/features/auth";
import { useLocale } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { AccountBanOverlay } from "@/features/security/components/account-ban-overlay";
import { SystemBroadcastBanner } from "@/components/shared/system-broadcast-banner";
import { socketService } from "@/lib/socket/socket-service";

function TmaInnerContent({ children }: { children: React.ReactNode }) {
  const { isReady, user: tgUser, startParam } = useTma();
  const { user: currentUser, isLoading: isAuthLoading } = useAuth();
  const [realtimeBan, setRealtimeBan] = useState<{ isBanned: boolean; reason?: string } | null>(null);

  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  // Derived ban status: immediately reflects initial user profile without extra effect/render cycles
  const isInitialBlocked = currentUser?.status === "BLOCKED";
  const isBanned = realtimeBan !== null ? realtimeBan.isBanned : isInitialBlocked;
  const banReason =
    realtimeBan?.reason || (isInitialBlocked ? "Account is blocked by administrator." : undefined);

  // Listen to realtime account status changes (e.g. user banned or suspended)
  useEffect(() => {
    const unsub = socketService.on("user:status_changed", (raw: unknown) => {
      const data = raw as { userId: string; status: string; reason?: string };
      if (currentUser && data.userId === currentUser.id) {
        if (data.status === "BLOCKED" || data.status === "BANNED" || data.status === "SUSPENDED") {
          setRealtimeBan({ isBanned: true, reason: data.reason });
        } else {
          setRealtimeBan({ isBanned: false });
        }
      }
    });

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

  if (!isReady || (isAuthLoading && !currentUser)) {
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
            Secure Session Verification
          </p>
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

      {/* Unified Authentication & Phone Link Modal */}
      <AuthModal />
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

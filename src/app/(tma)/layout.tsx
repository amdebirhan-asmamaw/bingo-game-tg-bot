"use client";

import React, { useEffect, useState } from "react";
import { Header } from "@/components/shared/header";
import { BottomNav } from "@/components/shared/bottom-nav";
import { useTma } from "@/lib/telegram/tma-provider";
import { useTelegramAuthMutation, PhoneLinkModal, useCurrentUser } from "@/features/auth";
import { tokenStorage } from "@/lib/auth/token-storage";

export default function TmaLayout({ children }: { children: React.ReactNode }) {
  const { initData, isReady } = useTma();
  const [needsPhoneTicket, setNeedsPhoneTicket] = useState<string | null>(null);
  const telegramAuthMutation = useTelegramAuthMutation();
  const { refetch: refetchUser } = useCurrentUser();

  useEffect(() => {
    // If we have Telegram initData and no access token yet, start auth
    if (isReady && initData && !tokenStorage.getAccessToken()) {
      telegramAuthMutation.mutate(initData, {
        onSuccess: (data) => {
          if (data.status === "needs_phone") {
            setNeedsPhoneTicket(data.ticket);
          }
        },
      });
    }
  }, [isReady, initData]);

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col bg-slate-950 pb-20 text-white shadow-2xl">
      <Header />
      <main className="flex-1 px-4 py-4">{children}</main>
      <BottomNav />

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

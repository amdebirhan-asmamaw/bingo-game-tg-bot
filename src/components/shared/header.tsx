"use client";

import React from "react";
import Image from "next/image";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth } from "@/features/auth";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { SoundToggle } from "./sound-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

export function Header() {
  const { user: tgUser } = useTma();
  const { user, isAuthenticated, isLoading, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();

  const displayName = isAuthenticated
    ? user?.fullName?.split(" ")[0] || tgUser?.first_name || "Player"
    : null;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md transition-colors">
      <Link href="/play" className="flex items-center gap-2">
        <div className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-surface-raised border border-border shadow-sm">
          <Image
            src="/app-logo.png"
            alt="Friends Bingo Logo"
            width={36}
            height={36}
            className="h-full w-full object-contain p-0.5"
            priority
          />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-black tracking-tight text-foreground leading-none">
            FRIENDS BINGO
          </span>
          <span className="text-[10px] text-muted-foreground font-medium leading-tight">
            {displayName ? `Hi, ${displayName}` : "Play & Win Real ETB"}
          </span>
        </div>
      </Link>

      <div className="flex items-center gap-2">
        {isLoading ? (
          <div className="flex h-7 w-20 items-center justify-center rounded-full border border-border bg-surface-raised px-3 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          </div>
        ) : isAuthenticated ? (
          <Link
            href="/wallet"
            onClick={() => haptics.selection()}
            className="flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-1 text-xs font-bold text-foreground shadow-sm transition hover:border-amber-500/50"
          >
            <span className="text-amber-500">💰</span>
            <span>{(wallet?.balance ?? 0).toLocaleString()}</span>
            <span className="text-[10px] text-muted-foreground">ETB</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("guest_prompt");
            }}
            className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-purple-700 to-indigo-600 px-3 py-1 text-xs font-bold text-white shadow-sm transition active:scale-95 dark:from-amber-500 dark:to-amber-600 dark:text-slate-950"
          >
            <span>🔑</span>
            <span>Sign In</span>
          </button>
        )}
        <LanguageSwitcher />
        <SoundToggle />
      </div>
    </header>
  );
}

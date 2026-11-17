"use client";

import React from "react";
import { useTma } from "@/lib/telegram/tma-provider";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { SoundToggle } from "./sound-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { Link } from "@/i18n/navigation";

export function Header() {
  const { user } = useTma();
  const { data: wallet } = useWalletQuery();

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md transition-colors">
      <Link href="/play" className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-800 to-amber-500 text-sm font-black text-white shadow-md shadow-amber-500/20">
          FB
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-black tracking-tight text-foreground leading-none">
            FRIENDS BINGO
          </span>
          <span className="text-[10px] text-muted-foreground font-medium leading-tight">
            {user?.first_name ? `Hi, ${user.first_name}` : "Telegram Mini App"}
          </span>
        </div>
      </Link>

      <div className="flex items-center gap-2">
        <Link
          href="/wallet"
          className="flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-1 text-xs font-bold text-foreground shadow-sm transition hover:border-amber-500/50"
        >
          <span className="text-amber-500">💰</span>
          <span>{(wallet?.balance ?? 0).toLocaleString()}</span>
          <span className="text-[10px] text-muted-foreground">ETB</span>
        </Link>
        <LanguageSwitcher />
        <SoundToggle />
      </div>
    </header>
  );
}

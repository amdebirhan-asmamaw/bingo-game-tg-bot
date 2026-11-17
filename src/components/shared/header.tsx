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
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-slate-800 bg-slate-950/80 px-4 backdrop-blur-md">
      <Link href="/play" className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-sm font-black text-white shadow-md shadow-blue-500/20">
          FB
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-black tracking-tight text-white leading-none">
            FRIENDS BINGO
          </span>
          <span className="text-[10px] text-slate-400 font-medium leading-tight">
            {user?.first_name ? `Hi, ${user.first_name}` : "Telegram Mini App"}
          </span>
        </div>
      </Link>

      <div className="flex items-center gap-2">
        <Link
          href="/wallet"
          className="flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900 px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:border-slate-600"
        >
          <span className="text-amber-400">💰</span>
          <span>{(wallet?.balance ?? 0).toLocaleString()}</span>
          <span className="text-[10px] text-slate-400">ETB</span>
        </Link>
        <LanguageSwitcher />
        <SoundToggle />
      </div>
    </header>
  );
}

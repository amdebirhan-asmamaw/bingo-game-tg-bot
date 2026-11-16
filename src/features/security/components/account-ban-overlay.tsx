"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useTma } from "@/lib/telegram/tma-provider";

interface AccountBanOverlayProps {
  reason?: string;
  isBanned: boolean;
}

export function AccountBanOverlay({ reason, isBanned }: AccountBanOverlayProps) {
  const t = useTranslations();
  const { openTelegramLink } = useTma();

  if (!isBanned) return null;

  const handleOpenTelegramSupport = () => {
    const supportUrl = "https://t.me/FriendsBingoSupport";
    if (openTelegramLink) {
      openTelegramLink(supportUrl);
    } else {
      window.open(supportUrl, "_blank");
    }
  };

  const handleCallSupport = () => {
    window.location.href = "tel:+251911234567";
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 backdrop-blur-xl">
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/30 bg-slate-900/90 p-6 text-center shadow-2xl shadow-rose-950/50">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-3xl text-rose-400 ring-4 ring-rose-500/20">
          🚫
        </div>

        <h2 className="text-lg font-black text-white">
          {t("accountBanned")}
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          {reason ||
            "Your account has been suspended due to security compliance or terms violation. If you believe this is an error, please reach out to our official support team immediately."}
        </p>

        <div className="mt-6 space-y-2.5">
          <Button
            type="button"
            onClick={handleOpenTelegramSupport}
            className="w-full rounded-2xl bg-blue-600 font-bold text-white hover:bg-blue-500 shadow-lg shadow-blue-600/30 flex items-center justify-center gap-2"
          >
            <span>💬</span>
            <span>Contact Support (@FriendsBingoSupport)</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleCallSupport}
            className="w-full rounded-2xl border-slate-700 bg-slate-800/80 font-bold text-slate-200 hover:bg-slate-700 flex items-center justify-center gap-2"
          >
            <span>📞</span>
            <span>Call Hotline (+251 911 234 567)</span>
          </Button>
        </div>

        <p className="mt-4 text-[10px] text-slate-500">
          Friends Bingo Official Security Guard
        </p>
      </div>
    </div>
  );
}

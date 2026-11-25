"use client";

import React from "react";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/use-auth";
import { useSupportConfigQuery } from "@/features/settings";
import {
  DEFAULT_PUBLIC_SUPPORT_CONFIG,
  toTelegramHandleUrl,
  toTelHref,
} from "@/features/settings/settings.types";
import { useTma } from "@/lib/telegram/tma-provider";

interface AccountBanOverlayProps {
  reason?: string;
  isBanned: boolean;
}

export function AccountBanOverlay({ reason, isBanned }: AccountBanOverlayProps) {
  const t = useTranslations();
  const { logout } = useAuth();
  const { data: supportConfig } = useSupportConfigQuery();
  const { openTelegramLink } = useTma();

  if (!isBanned) return null;

  const telegramUsername =
    supportConfig?.telegramUsername || DEFAULT_PUBLIC_SUPPORT_CONFIG.telegramUsername;
  const hotline = supportConfig?.phoneNumber1 || DEFAULT_PUBLIC_SUPPORT_CONFIG.phoneNumber1;

  const handleOpenTelegramSupport = () => {
    const supportUrl = toTelegramHandleUrl(telegramUsername);
    if (openTelegramLink) {
      openTelegramLink(supportUrl);
    } else {
      window.open(supportUrl, "_blank");
    }
  };

  const handleCallSupport = () => {
    window.location.href = toTelHref(hotline);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xl">
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/30 bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-3xl text-rose-500 ring-4 ring-rose-500/20">
          🚫
        </div>

        <h2 className="text-lg font-black text-foreground">
          {t("accountBanned")}
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {reason ||
            "Your account has been suspended due to security compliance or terms violation. If you believe this is an error, please reach out to our official support team immediately."}
        </p>

        <div className="mt-6 space-y-2.5">
          <Button
            type="button"
            onClick={handleOpenTelegramSupport}
            className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 font-bold text-white dark:text-slate-950 hover:opacity-90 shadow-md flex items-center justify-center gap-2"
          >
            <span>💬</span>
            <span>Contact Support (@{telegramUsername})</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleCallSupport}
            className="w-full rounded-2xl border border-border bg-surface-raised font-bold text-foreground hover:border-amber-500/40 flex items-center justify-center gap-2"
          >
            <span>📞</span>
            <span>Call Hotline ({hotline})</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            onClick={() => void logout()}
            className="w-full rounded-2xl border border-rose-500/30 bg-rose-500/10 font-bold text-rose-500 hover:bg-rose-500/20 flex items-center justify-center gap-2"
          >
            <LogOut className="h-4 w-4" />
            <span>{t("logout")}</span>
          </Button>
        </div>

        <p className="mt-4 text-[10px] text-muted-foreground">
          Friends Bingo Official Security Guard
        </p>
      </div>
    </div>
  );
}

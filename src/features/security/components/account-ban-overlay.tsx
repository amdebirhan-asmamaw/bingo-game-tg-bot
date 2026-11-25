"use client";

import React from "react";
import { Ban, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { SupportContactLinks } from "@/features/support/components/support-contact-links";
import { haptics } from "@/lib/telegram/haptics";

interface AccountBanOverlayProps {
  reason?: string;
  isBanned: boolean;
  onAcknowledge?: () => void;
}

export function AccountBanOverlay({ reason, isBanned, onAcknowledge }: AccountBanOverlayProps) {
  const t = useTranslations();
  const tm = useTranslations("messagesFlow");

  if (!isBanned) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="account-ban-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xl"
    >
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/30 bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500 ring-4 ring-rose-500/20">
          <Ban className="h-8 w-8" aria-hidden="true" />
        </div>

        <h2 id="account-ban-title" className="text-lg font-black text-foreground">
          {t("accountBanned")}
        </h2>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {reason || tm("accountBannedDefaultReason")}
        </p>

        {/* Admin-configured contacts (with offline fallbacks). */}
        <SupportContactLinks className="mt-6" />

        {onAcknowledge && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onAcknowledge();
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-black text-foreground transition hover:border-rose-500/40 active:scale-95"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{t("signOutAndDismiss")}</span>
          </button>
        )}
      </div>
    </div>
  );
}

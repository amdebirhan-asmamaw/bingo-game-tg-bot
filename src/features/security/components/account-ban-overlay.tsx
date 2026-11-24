"use client";

import React from "react";
import { Ban } from "lucide-react";
import { useTranslations } from "next-intl";
import { SupportContactLinks } from "@/features/support/components/support-contact-links";

interface AccountBanOverlayProps {
  reason?: string;
  isBanned: boolean;
}

export function AccountBanOverlay({ reason, isBanned }: AccountBanOverlayProps) {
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

        {/* Admin-configured contacts (no hard-coded numbers). */}
        <SupportContactLinks className="mt-6" />
      </div>
    </div>
  );
}

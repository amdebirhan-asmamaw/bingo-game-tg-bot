"use client";

import React, { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";

interface TelegramBackButtonProps {
  title: string;
  subtitle?: string;
  fallbackHref?: string;
  rightSlot?: React.ReactNode;
}

export function SubpageHeader({
  title,
  subtitle,
  fallbackHref = "/settings",
  rightSlot,
}: TelegramBackButtonProps) {
  const router = useRouter();

  const handleBack = React.useCallback(() => {
    haptics.selection();
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  }, [fallbackHref, router]);

  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp?.BackButton) return;

    webApp.BackButton.show();
    webApp.BackButton.onClick(handleBack);

    return () => {
      webApp.BackButton.offClick(handleBack);
      webApp.BackButton.hide();
    };
  }, [handleBack]);

  return (
    <div className="flex items-center justify-between gap-3 pb-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={handleBack}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-surface-raised active:scale-95"
          aria-label="Go back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-black tracking-tight text-foreground">{title}</h1>
          {subtitle && (
            <p className="truncate text-[11px] font-medium text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}

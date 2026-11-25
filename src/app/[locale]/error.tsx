"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";

export default function LocaleErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-12 text-center">
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/30 bg-card p-6 shadow-lg space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-black text-foreground">{t("errorBoundaryTitle")}</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("errorBoundarySubtitle")}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-amber-500 py-2.5 text-xs font-black text-slate-950"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("retry")}</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 rounded-2xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground"
          >
            {t("reloadApp")}
          </button>
        </div>
      </div>
    </div>
  );
}

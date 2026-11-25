"use client";

import React from "react";
import { RefreshCw, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col items-center justify-center p-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h2 className="text-base font-black text-foreground">
        {t("walletFlow.depositConfigUnavailableTitle") || "Something went wrong"}
      </h2>
      <p className="mt-1.5 max-w-xs text-xs text-muted-foreground">
        {error?.message || "An unexpected error occurred while rendering this view."}
      </p>
      <div className="mt-5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-400 active:scale-95"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t("retry")}</span>
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground hover:bg-surface-raised"
        >
          {t("walletFlow.historyRefresh")}
        </button>
      </div>
    </div>
  );
}

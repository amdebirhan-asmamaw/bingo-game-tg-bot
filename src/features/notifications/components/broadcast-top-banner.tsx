"use client";

import React from "react";
import { Megaphone, ShieldAlert, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { useBroadcastsQuery, useDismissBroadcastMutation } from "../notifications.queries";

export function BroadcastTopBanner() {
  const { data } = useBroadcastsQuery();
  const dismissMutation = useDismissBroadcastMutation();

  const latest = data?.broadcasts?.[0];
  if (!latest) return null;

  const canDismiss = latest.category === "DISMISSIBLE";
  const isForcedNotice = latest.category === "FORCED";

  return (
    <div
      className={`mx-4 mt-2 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 shadow-sm transition-colors ${
        isForcedNotice
          ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
          : "border-primary/25 bg-card text-foreground"
      }`}
    >
      <Link
        href="/notifications"
        onClick={() => haptics.selection()}
        className="flex min-w-0 flex-1 items-center gap-2.5"
      >
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
            isForcedNotice
              ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
              : "bg-primary/10 text-primary dark:bg-gold/15 dark:text-gold"
          }`}
        >
          {isForcedNotice ? <ShieldAlert className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-extrabold">{latest.title}</p>
          <p className="truncate text-[11px] text-muted-foreground">{latest.body}</p>
        </div>
      </Link>

      {canDismiss && (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            dismissMutation.mutate(latest.id);
          }}
          disabled={dismissMutation.isPending}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-raised hover:text-foreground transition-colors"
          aria-label="Dismiss announcement"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

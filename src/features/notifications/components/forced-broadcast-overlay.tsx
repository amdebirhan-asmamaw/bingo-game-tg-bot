"use client";

import React from "react";
import { AlertTriangle, MessageCircle } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { useBroadcastsQuery } from "../notifications.queries";

export function ForcedBroadcastOverlay() {
  const { data } = useBroadcastsQuery();
  const forced = data?.forcedBroadcast;

  if (!forced || !forced.forcedLive) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-5 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-3xl border border-amber-500/35 bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/25">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
          Important House Notice
        </span>
        <h2 className="mt-3 text-lg font-black text-foreground">{forced.title}</h2>
        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
          {forced.body}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/support"
            onClick={() => haptics.selection()}
            className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-raised py-3 text-xs font-bold text-foreground hover:border-primary/40 transition-colors"
          >
            <MessageCircle className="h-4 w-4 text-primary dark:text-gold" />
            <span>Need Help? Contact Support</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

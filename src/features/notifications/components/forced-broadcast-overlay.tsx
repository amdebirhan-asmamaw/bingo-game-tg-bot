"use client";

import React from "react";
import { Modal } from "@/components/ui/modal";
import { AlertTriangle } from "lucide-react";
import { useBroadcastsQuery } from "../notifications.queries";

export function ForcedBroadcastOverlay() {
  const { data } = useBroadcastsQuery();
  const forced = data?.forcedBroadcast;

  if (!forced || !forced.forcedLive) return null;

  return (
    // Blocking system notice above everything; not dismissible.
    <Modal layer="system" backdropClassName="p-5" className="max-w-sm border-amber-500/35 p-6 text-center">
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
    </Modal>
  );
}

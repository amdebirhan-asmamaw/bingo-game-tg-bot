"use client";

import React, { useState, useEffect } from "react";
import { socketService } from "@/lib/socket/socket-service";
import { haptics } from "@/lib/telegram/haptics";

export interface SystemBroadcast {
  id: string;
  title: string;
  message: string;
  level?: "info" | "warning" | "critical";
}

export function SystemBroadcastBanner() {
  const [broadcast, setBroadcast] = useState<SystemBroadcast | null>(null);

  useEffect(() => {
    const unsub = socketService.on("system:broadcast", (raw: unknown) => {
      const data = raw as SystemBroadcast;
      if (data && data.message) {
        setBroadcast(data);
        haptics.notification("warning");
      }
    });

    return () => {
      unsub();
    };
  }, []);

  if (!broadcast) return null;

  const isCritical = broadcast.level === "critical";
  const isWarning = broadcast.level === "warning";

  return (
    <div
      className={`mx-4 mb-3 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md transition-all ${
        isCritical
          ? "border-rose-500/40 bg-rose-950/80 text-rose-200 shadow-rose-950/50"
          : isWarning
          ? "border-amber-500/40 bg-amber-950/80 text-amber-200 shadow-amber-950/50"
          : "border-blue-500/40 bg-blue-950/80 text-blue-200 shadow-blue-950/50"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="text-base shrink-0">
          {isCritical ? "🚨" : isWarning ? "⚠️" : "📢"}
        </span>
        <div className="min-w-0">
          {broadcast.title && (
            <p className="truncate text-xs font-bold leading-none">{broadcast.title}</p>
          )}
          <p className="truncate text-[11px] opacity-90">{broadcast.message}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          haptics.selection();
          setBroadcast(null);
        }}
        className="rounded-lg p-1 text-slate-400 hover:text-white"
        aria-label="Dismiss banner"
      >
        ✕
      </button>
    </div>
  );
}

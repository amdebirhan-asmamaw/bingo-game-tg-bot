"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, X } from "lucide-react";
import type { CartelaReservationResult } from "../games.types";
import { CountdownTargetTracker, serverClock } from "../live-state-engine";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";

interface CartelaReservationSheetProps {
  reservation: CartelaReservationResult | null;
  entryFee: number;
  isConfirming: boolean;
  isCancelling: boolean;
  onConfirm: (reservationId: string) => void;
  onCancel: (reservationId: string) => void;
}

export function CartelaReservationSheet({
  reservation,
  entryFee,
  isConfirming,
  isCancelling,
  onConfirm,
  onCancel,
}: CartelaReservationSheetProps) {
  const trackerRef = useRef(new CountdownTargetTracker());
  const expiredFiredRef = useRef<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!reservation?.expiresAt) return;
    const tick = () => {
      const secs = trackerRef.current.readSeconds(reservation.expiresAt, serverClock.getSyncedNow());
      setSecondsLeft(secs);
      if (secs <= 0 && expiredFiredRef.current !== reservation.id) {
        expiredFiredRef.current = reservation.id;
        onCancel(reservation.id);
      }
    };
    tick();
    const interval = setInterval(tick, 400);
    return () => clearInterval(interval);
  }, [reservation?.expiresAt, reservation?.id, onCancel]);

  if (!reservation) return null;

  return (
    <div className="rounded-2xl border-2 border-amber-500/60 bg-card p-3.5 shadow-lg space-y-2.5 animate-in fade-in-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-500 font-black text-xs tabular-nums">
            #{reservation.cartelaNumber ?? "?"}
          </div>
          <div>
            <p className="text-xs font-black text-foreground">Cartela Hold Active</p>
            <p className="text-[10px] text-muted-foreground tabular-nums">
              Entry Fee: {formatMoney(entryFee)} {CURRENCY}
            </p>
          </div>
        </div>

        <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-black text-amber-600 dark:text-amber-300 tabular-nums">
          <Clock className="h-3.5 w-3.5" />
          <span>{secondsLeft}s</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onCancel(reservation.id)}
          disabled={isCancelling || isConfirming}
          className="flex items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          <span>Release Hold</span>
        </button>

        <button
          type="button"
          onClick={() => onConfirm(reservation.id)}
          disabled={isConfirming || isCancelling || secondsLeft <= 0}
          className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{isConfirming ? "Confirming..." : "Confirm Entry"}</span>
        </button>
      </div>
    </div>
  );
}

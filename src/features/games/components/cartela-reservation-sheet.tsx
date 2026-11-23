"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Clock, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import { CURRENCY } from "@/lib/utils/money.util";
import type { CartelaReservationResult } from "../games.types";
import { useSecondsUntil } from "../hooks/use-server-now";

const NO_MARKS: ReadonlySet<number> = new Set();

interface CartelaReservationSheetProps {
  reservation: CartelaReservationResult;
  /** What the player pays for this card (0 when covered by bonus / free game). */
  priceLabel: string | null;
  isConfirming: boolean;
  isCancelling: boolean;
  onConfirm: (reservationId: string) => void;
  onCancel: (reservationId: string) => void;
}

/** A held cartela: its board, a server-synced countdown, confirm / release. */
export function CartelaReservationSheet({
  reservation,
  priceLabel,
  isConfirming,
  isCancelling,
  onConfirm,
  onCancel,
}: CartelaReservationSheetProps) {
  const t = useTranslations("arena");
  const secondsLeft = useSecondsUntil(reservation.expiresAt);

  // Release exactly once when the hold expires (the callback may change identity).
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
  const expiredRef = useRef<string | null>(null);
  useEffect(() => {
    if (secondsLeft > 0 || expiredRef.current === reservation.id) return;
    expiredRef.current = reservation.id;
    onCancelRef.current(reservation.id);
  }, [secondsLeft, reservation.id]);

  const busy = isConfirming || isCancelling;

  return (
    <div className="space-y-3 rounded-2xl border-2 border-amber-500/60 bg-card p-3 shadow-lg animate-in fade-in-0 slide-in-from-bottom-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-black text-foreground">{t("holdTitle", { number: reservation.cartelaNumber ?? "?" })}</p>
          {priceLabel && (
            <p className="text-[11px] tabular-nums text-muted-foreground">
              {priceLabel} {CURRENCY}
            </p>
          )}
        </div>
        <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-black tabular-nums text-amber-700 dark:text-amber-300">
          <Clock className="h-3.5 w-3.5" />
          {secondsLeft}s
        </span>
      </div>

      {reservation.matrix && (
        <div className="flex justify-center">
          <CartelaCard
            cartelaNumber={reservation.cartelaNumber ?? 0}
            matrix={reservation.matrix}
            markedIndices={NO_MARKS}
            isInteractive={false}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onCancel(reservation.id)}
          disabled={busy}
          className="flex h-11 items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised text-xs font-bold text-muted-foreground disabled:opacity-50"
        >
          <X className="h-4 w-4" />
          {t("releaseHold")}
        </button>
        <button
          type="button"
          onClick={() => onConfirm(reservation.id)}
          disabled={busy || secondsLeft <= 0}
          className="flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-black text-white shadow-sm disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          {isConfirming ? t("confirming") : t("confirmEntry")}
        </button>
      </div>
    </div>
  );
}

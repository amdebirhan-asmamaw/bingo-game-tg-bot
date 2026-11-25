"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, Clock, Ticket, Wallet, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import { CURRENCY } from "@/lib/utils/money.util";
import type { CartelaReservationResult } from "../games.types";
import { useSecondsUntil } from "../hooks/use-server-now";

const NO_MARKS: ReadonlySet<number> = new Set();

interface CartelaReservationSheetProps {
  reservation?: CartelaReservationResult | null;
  /** Read-only preview mode when tapping an already-registered `#chip` in the toolbar. */
  ownedCard?: Cartela | null;
  priceLabel?: string | null;
  canUseTickets?: boolean;
  ticketBalance?: number;
  payWithTickets?: boolean;
  onPayWithTicketsChange?: (useTickets: boolean) => void;
  isConfirming?: boolean;
  isCancelling?: boolean;
  onConfirm?: (reservationId: string) => void;
  onCancel?: (reservationId: string) => void;
  onCloseOwned?: () => void;
}

/**
 * Slide-up bottom sheet for single-card hold & confirm OR read-only owned preview
 * (mirrors mobile `CartelaRegistrationSheet` inside `showModalBottomSheet`).
 */
export function CartelaReservationSheet({
  reservation = null,
  ownedCard = null,
  priceLabel = null,
  canUseTickets = false,
  ticketBalance = 0,
  payWithTickets = false,
  onPayWithTicketsChange,
  isConfirming = false,
  isCancelling = false,
  onConfirm,
  onCancel,
  onCloseOwned,
}: CartelaReservationSheetProps) {
  const t = useTranslations("arena");
  const secondsLeft = useSecondsUntil(reservation?.expiresAt ?? null);

  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
  const expiredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!reservation || secondsLeft > 0 || expiredRef.current === reservation.id) return;
    expiredRef.current = reservation.id;
    onCancelRef.current?.(reservation.id);
  }, [secondsLeft, reservation]);

  if (ownedCard) {
    return (
      <BottomSheet
        open
        onClose={() => onCloseOwned?.()}
        title={`#${ownedCard.cartelaNumber}`}
        subtitle={t("thisIsYours")}
        headerRight={
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
            {t("yoursShort")}
          </span>
        }
      >
        <div className="space-y-3">
          <div className="mx-auto max-w-[260px]">
            <CartelaCard
              cartelaNumber={ownedCard.cartelaNumber}
              matrix={ownedCard.matrix}
              markedIndices={NO_MARKS}
              isInteractive={false}
            />
          </div>
          <button
            type="button"
            onClick={() => onCloseOwned?.()}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-border bg-surface-raised text-xs font-black text-foreground active:scale-95"
          >
            {t("close")}
          </button>
        </div>
      </BottomSheet>
    );
  }

  if (!reservation) return null;
  const busy = isConfirming || isCancelling;
  const usingTickets = Boolean(canUseTickets && payWithTickets);
  const subtitle = usingTickets
    ? t("ticketsUsed", { count: 1 })
    : priceLabel
      ? `${priceLabel} ${CURRENCY}`
      : t("freeEntry");

  return (
    <BottomSheet
      open
      dismissible={!isConfirming}
      onClose={() => onCancel?.(reservation.id)}
      title={t("holdTitle", { number: reservation.cartelaNumber ?? "?" })}
      subtitle={subtitle}
      headerRight={
        <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-black tabular-nums text-amber-700 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          {secondsLeft}s
        </span>
      }
    >
      <div className="space-y-3">
        {reservation.matrix && (
          <div className="mx-auto max-w-[260px]">
            <CartelaCard
              cartelaNumber={reservation.cartelaNumber ?? 0}
              matrix={reservation.matrix}
              markedIndices={NO_MARKS}
              isInteractive={false}
            />
          </div>
        )}

        {canUseTickets && onPayWithTicketsChange && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-surface-raised p-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => onPayWithTicketsChange(true)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-black transition-colors ${
                payWithTickets
                  ? "bg-amber-500 text-slate-950 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>
                {t("payWithTickets")} ({ticketBalance})
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPayWithTicketsChange(false)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-black transition-colors ${
                !payWithTickets
                  ? "bg-purple-700 text-white shadow-xs dark:bg-emerald-600"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{t("payWithBalance")}</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onCancel?.(reservation.id)}
            disabled={busy}
            className="flex h-11 items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised text-xs font-bold text-muted-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            {t("releaseHold")}
          </button>
          <button
            type="button"
            onClick={() => onConfirm?.(reservation.id)}
            disabled={busy || secondsLeft <= 0}
            className="flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-black text-white shadow-sm disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isConfirming ? t("confirming") : t("confirmEntry")}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

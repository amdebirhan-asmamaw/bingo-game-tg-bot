"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { CheckCircle2, Clock, Ticket, Trash2, Wallet, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cartelasApi } from "@/features/cartelas/cartelas.api";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import type { CartelaReservationResult } from "../games.types";
import { useSecondsUntil } from "../hooks/use-server-now";

const NO_MARKS: ReadonlySet<number> = new Set();

interface BulkCartelaReviewSheetProps {
  sessionId: string;
  reservations: CartelaReservationResult[];
  totalCostLabel: string;
  canUseTickets?: boolean;
  ticketBalance?: number;
  payWithTickets?: boolean;
  ticketShortfall?: number;
  onPayWithTicketsChange?: (useTickets: boolean) => void;
  isConfirming: boolean;
  onRemoveOne: (reservationId: string) => void;
  onCancelAll: () => void;
  onConfirmAll: () => void;
}

/**
 * Slide-up bottom sheet for multi-card hold & 5×5 board review
 * (mirrors mobile `BulkCartelaReviewSheet` inside `showModalBottomSheet`).
 */
export function BulkCartelaReviewSheet({
  sessionId,
  reservations,
  totalCostLabel,
  canUseTickets = false,
  ticketBalance = 0,
  payWithTickets = false,
  ticketShortfall = 0,
  onPayWithTicketsChange,
  isConfirming,
  onRemoveOne,
  onCancelAll,
  onConfirmAll,
}: BulkCartelaReviewSheetProps) {
  const t = useTranslations("arena");
  const [removingIds, setRemovingIds] = useState<ReadonlySet<string>>(() => new Set());

  const earliestExpiry = useMemo(() => {
    let minIso: string | null = null;
    let minMs = Number.POSITIVE_INFINITY;
    for (const r of reservations) {
      const ms = new Date(r.expiresAt).getTime();
      if (Number.isFinite(ms) && ms < minMs) {
        minMs = ms;
        minIso = r.expiresAt;
      }
    }
    return minIso;
  }, [reservations]);

  const secondsLeft = useSecondsUntil(earliestExpiry);

  useEffect(() => {
    if (earliestExpiry && secondsLeft <= 0 && reservations.length > 0) {
      onCancelAll();
    }
  }, [earliestExpiry, secondsLeft, reservations.length, onCancelAll]);

  const boardQueries = useQueries({
    queries: reservations.map((r) => ({
      queryKey: ["cartelas", "board", r.cartelaId, sessionId],
      queryFn: () => cartelasApi.getBoard(r.cartelaId, sessionId),
      enabled: !r.matrix,
      staleTime: 60_000,
    })),
  });

  if (reservations.length === 0) return null;

  return (
    <BottomSheet
      open
      dismissible={!isConfirming}
      onClose={onCancelAll}
      title={t("reviewCount", { count: reservations.length })}
      subtitle={`${t("total")}: ${totalCostLabel}`}
      headerRight={
        <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-black tabular-nums text-amber-700 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          {secondsLeft}s
        </span>
      }
    >
      <div className="space-y-3">
        {/* Removable number chips */}
        <div className="flex flex-wrap gap-1.5">
          {reservations.map((res, idx) => {
            const number = res.cartelaNumber ?? boardQueries[idx]?.data?.cartelaNumber ?? 0;
            const isRemoving = removingIds.has(res.id);
            return (
              <button
                key={res.id}
                type="button"
                disabled={isConfirming || isRemoving}
                onClick={() => {
                  setRemovingIds((s) => new Set([...s, res.id]));
                  onRemoveOne(res.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-raised px-2 py-1 text-[11px] font-black tabular-nums text-foreground hover:border-rose-500/50 disabled:opacity-40"
              >
                <span>#{number || "?"}</span>
                <X className="h-3 w-3 text-muted-foreground" />
              </button>
            );
          })}
        </div>

        {/* 2-up / horizontal board previews */}
        <div className="grid max-h-[48dvh] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
          {reservations.map((res, idx) => {
            const fetched = boardQueries[idx]?.data;
            const matrix = res.matrix ?? fetched?.matrix;
            const number = res.cartelaNumber ?? fetched?.cartelaNumber ?? 0;
            const isRemoving = removingIds.has(res.id);

            return (
              <div
                key={res.id}
                className="space-y-1 rounded-xl border border-border bg-surface-raised p-1.5"
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-black tabular-nums text-foreground">
                    #{number || "?"}
                  </span>
                  <button
                    type="button"
                    disabled={isConfirming || isRemoving}
                    onClick={() => {
                      setRemovingIds((s) => new Set([...s, res.id]));
                      onRemoveOne(res.id);
                    }}
                    aria-label={`Remove cartela #${number}`}
                    className="rounded p-0.5 text-rose-600 hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                {matrix ? (
                  <CartelaCard
                    cartelaNumber={number}
                    matrix={matrix}
                    markedIndices={NO_MARKS}
                    isInteractive={false}
                    density="live"
                  />
                ) : (
                  <div className="aspect-square animate-pulse rounded-lg bg-card" />
                )}
              </div>
            );
          })}
        </div>

        {canUseTickets && onPayWithTicketsChange && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-surface-raised p-1">
              <button
                type="button"
                disabled={isConfirming}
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
                disabled={isConfirming}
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
            {payWithTickets && ticketShortfall > 0 && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                You need {reservations.length} tickets to pay all with tickets (you have {ticketBalance}). Remove {ticketShortfall} card(s) or switch to wallet balance.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancelAll}
            disabled={isConfirming}
            className="flex h-11 items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised text-xs font-bold text-muted-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            {t("releaseHold")}
          </button>
          <button
            type="button"
            onClick={onConfirmAll}
            disabled={isConfirming || secondsLeft <= 0 || (canUseTickets && payWithTickets && ticketShortfall > 0)}
            className="flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-black text-white shadow-sm disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isConfirming ? t("confirming") : `${t("confirmEntry")} (${reservations.length})`}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

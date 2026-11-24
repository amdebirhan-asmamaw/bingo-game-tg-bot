"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { CheckCircle2, Clock, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cartelasApi } from "@/features/cartelas/cartelas.api";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import type { CartelaReservationResult } from "../games.types";
import { useSecondsUntil } from "../hooks/use-server-now";

const NO_MARKS: ReadonlySet<number> = new Set();

interface BulkCartelaReviewSheetProps {
  sessionId: string;
  reservations: CartelaReservationResult[];
  totalCostLabel: string;
  isConfirming: boolean;
  onRemoveOne: (reservationId: string) => void;
  onCancelAll: () => void;
  onConfirmAll: () => void;
}

/**
 * Multi-card hold & 5x5 board review sheet (mirrors mobile `BulkCartelaReviewSheet`):
 * prefetches held boards via `/cartelas/:id/board`, lets users remove individual
 * cards before paying, counts down the server hold expiry, and confirms all holds.
 */
export function BulkCartelaReviewSheet({
  sessionId,
  reservations,
  totalCostLabel,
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
    <div className="space-y-3 rounded-2xl border-2 border-amber-500/60 bg-card p-3.5 shadow-lg animate-in fade-in-0 slide-in-from-bottom-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-black text-foreground">
            Holding {reservations.length} cartela{reservations.length > 1 ? "s" : ""}
          </p>
          <p className="text-[11px] tabular-nums text-muted-foreground">
            {t("total")}: <strong className="text-foreground">{totalCostLabel}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-black tabular-nums text-amber-700 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {secondsLeft}s
          </span>
          <button
            type="button"
            onClick={onCancelAll}
            disabled={isConfirming}
            aria-label={t("releaseHold")}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex max-h-72 gap-2.5 overflow-x-auto pb-1 snap-x">
        {reservations.map((res, idx) => {
          const fetched = boardQueries[idx]?.data;
          const matrix = res.matrix ?? fetched?.matrix;
          const number = res.cartelaNumber ?? fetched?.cartelaNumber ?? 0;
          const isRemoving = removingIds.has(res.id);

          return (
            <div
              key={res.id}
              className="w-56 shrink-0 snap-center space-y-1.5 rounded-2xl border border-border bg-surface-raised p-2"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-black text-foreground tabular-nums">
                  Card #{number || "?"}
                </span>
                <button
                  type="button"
                  disabled={isConfirming || isRemoving}
                  onClick={() => {
                    setRemovingIds((s) => new Set([...s, res.id]));
                    onRemoveOne(res.id);
                  }}
                  aria-label={`Remove cartela #${number}`}
                  className="flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-bold text-rose-600 hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
              {matrix ? (
                <CartelaCard
                  cartelaNumber={number}
                  matrix={matrix}
                  markedIndices={NO_MARKS}
                  isInteractive={false}
                />
              ) : (
                <div className="h-44 animate-pulse rounded-xl bg-card" />
              )}
            </div>
          );
        })}
      </div>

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
          disabled={isConfirming || secondsLeft <= 0}
          className="flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-black text-white shadow-sm disabled:opacity-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          {isConfirming ? t("confirming") : `${t("confirmEntry")} (${reservations.length})`}
        </button>
      </div>
    </div>
  );
}

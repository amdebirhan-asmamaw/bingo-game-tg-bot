"use client";

import { useQueries } from "@tanstack/react-query";
import { CheckCircle2, Ticket, Trash2, Wallet, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cartelasApi } from "@/features/cartelas/cartelas.api";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";

const NO_MARKS: ReadonlySet<number> = new Set();

export interface BulkReviewItem {
  cartelaId: string;
  cartelaNumber: number;
}

interface BulkCartelaReviewSheetProps {
  sessionId: string;
  items: BulkReviewItem[];
  totalCostLabel: string;
  canUseTickets?: boolean;
  ticketBalance?: number;
  payWithTickets?: boolean;
  ticketShortfall?: number;
  onPayWithTicketsChange?: (useTickets: boolean) => void;
  isConfirming: boolean;
  onRemoveOne: (cartelaId: string) => void;
  onClose: () => void;
  onConfirmAll: () => void;
}

/**
 * Review of the local multi-selection before one bulk registration (mirrors mobile
 * `BulkCartelaReviewSheet`): no server hold, so no expiry countdown — cards are
 * claimed atomically by Register, and any taken meanwhile come back as failures.
 */
export function BulkCartelaReviewSheet({
  sessionId,
  items,
  totalCostLabel,
  canUseTickets = false,
  ticketBalance = 0,
  payWithTickets = false,
  ticketShortfall = 0,
  onPayWithTicketsChange,
  isConfirming,
  onRemoveOne,
  onClose,
  onConfirmAll,
}: BulkCartelaReviewSheetProps) {
  const t = useTranslations("arena");

  const boardQueries = useQueries({
    queries: items.map((item) => ({
      queryKey: ["cartelas", "board", item.cartelaId, sessionId],
      queryFn: () => cartelasApi.getBoard(item.cartelaId, sessionId),
      staleTime: 60_000,
    })),
  });

  if (items.length === 0) return null;

  return (
    <BottomSheet
      open
      dismissible={!isConfirming}
      onClose={onClose}
      title={t("reviewCount", { count: items.length })}
      subtitle={`${t("total")}: ${totalCostLabel}`}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <button
              key={item.cartelaId}
              type="button"
              disabled={isConfirming}
              onClick={() => onRemoveOne(item.cartelaId)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-raised px-2 py-1 text-[11px] font-black tabular-nums text-foreground hover:border-rose-500/50 disabled:opacity-40"
            >
              <span>#{item.cartelaNumber}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
        </div>

        <div className="grid max-h-[48dvh] grid-cols-2 gap-2 overflow-y-auto pr-0.5">
          {items.map((item, idx) => {
            const matrix = boardQueries[idx]?.data?.matrix;
            return (
              <div key={item.cartelaId} className="space-y-1 rounded-xl border border-border bg-surface-raised p-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-black tabular-nums text-foreground">#{item.cartelaNumber}</span>
                  <button
                    type="button"
                    disabled={isConfirming}
                    onClick={() => onRemoveOne(item.cartelaId)}
                    aria-label={t("removeCartela", { number: item.cartelaNumber })}
                    className="rounded p-0.5 text-rose-600 hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                {matrix ? (
                  <CartelaCard
                    cartelaNumber={item.cartelaNumber}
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
                  payWithTickets ? "bg-amber-500 text-slate-950 shadow-xs" : "text-muted-foreground hover:text-foreground"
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
                {t("ticketShortfall", { needed: items.length, have: ticketBalance, remove: ticketShortfall })}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirming}
            className="flex h-11 items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised text-xs font-bold text-muted-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
            {t("back")}
          </button>
          <button
            type="button"
            onClick={onConfirmAll}
            disabled={isConfirming || (canUseTickets && payWithTickets && ticketShortfall > 0)}
            className="flex h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-black text-white shadow-sm disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isConfirming ? t("confirming") : `${t("confirmEntry")} (${items.length})`}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

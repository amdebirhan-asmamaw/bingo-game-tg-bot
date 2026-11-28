"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Eye, Ticket, Wallet, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { cartelasApi } from "@/features/cartelas/cartelas.api";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";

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
  // Compact chips like mobile: only the tapped cartela's board is loaded and shown.
  const [previewId, setPreviewId] = useState<string | null>(null);
  const sortedItems = useMemo(
    () => [...items].sort((a, b) => a.cartelaNumber - b.cartelaNumber),
    [items],
  );
  const previewItem = items.find((item) => item.cartelaId === previewId) ?? null;
  const { data: previewBoard, isLoading: previewLoading } = useQuery({
    queryKey: ["cartelas", "board", previewItem?.cartelaId, sessionId],
    queryFn: () => cartelasApi.getBoard(previewItem!.cartelaId, sessionId),
    enabled: previewItem != null,
    staleTime: 60_000,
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
        <p className="text-[10px] font-semibold text-muted-foreground">{t("reviewTapToPreview")}</p>
        <div className="flex max-h-[30dvh] flex-wrap content-start gap-1.5 overflow-y-auto pr-0.5">
          {sortedItems.map((item) => {
            const active = item.cartelaId === previewId;
            return (
              <div
                key={item.cartelaId}
                className={cn(
                  "inline-flex select-none items-center overflow-hidden rounded-lg border text-[11px] font-black tabular-nums [-webkit-touch-callout:none]",
                  active ? "border-purple-500 bg-purple-500/15 text-foreground" : "border-border bg-surface-raised text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setPreviewId(active ? null : item.cartelaId);
                  }}
                  aria-pressed={active}
                  className="inline-flex items-center gap-1 py-1 pl-2 pr-1"
                >
                  <Eye className="h-3 w-3 text-muted-foreground" />#{item.cartelaNumber}
                </button>
                <button
                  type="button"
                  disabled={isConfirming}
                  onClick={() => {
                    if (active) setPreviewId(null);
                    onRemoveOne(item.cartelaId);
                  }}
                  aria-label={t("removeCartela", { number: item.cartelaNumber })}
                  className="py-1 pl-0.5 pr-1.5 text-muted-foreground hover:text-rose-600 disabled:opacity-40"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {previewItem && (
          <div className="mx-auto w-full max-w-[16rem] space-y-1 rounded-xl border border-border bg-surface-raised p-1.5 animate-in fade-in-0 duration-150">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-black tabular-nums text-foreground">#{previewItem.cartelaNumber}</span>
              <button
                type="button"
                onClick={() => setPreviewId(null)}
                aria-label={t("back")}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {previewBoard?.matrix ? (
              <CartelaCard
                cartelaNumber={previewItem.cartelaNumber}
                matrix={previewBoard.matrix}
                markedIndices={NO_MARKS}
                isInteractive={false}
                density="live"
              />
            ) : (
              <div className={cn("aspect-square rounded-lg bg-card", previewLoading && "animate-pulse")} />
            )}
          </div>
        )}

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

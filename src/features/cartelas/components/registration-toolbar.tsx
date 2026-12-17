"use client";

import { useState } from "react";
import { Check, Gift, Search, Shuffle, Ticket, Wallet, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";

interface RegistrationToolbarProps {
  walletBalance: number | null;
  remainingBalance: number | null;
  bonusBalance: number;
  isFreeEntry: boolean;
  canUseTickets: boolean;
  ticketBalance: number;
  payWithTickets: boolean;
  onPayWithTicketsChange: (useTickets: boolean) => void;
  selectMode: boolean;
  onSelectModeChange: (enabled: boolean) => void;
  canSelectMore: boolean;
  /** Tapped Select while nothing more can be selected (cap / balance): explain why. */
  onSelectBlocked?: () => void;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  isShuffled: boolean;
  onShuffle: () => void;
  ownedCards: readonly Cartela[];
  onPreviewOwned: (card: Cartela) => void;
}

const COLLAPSED_CHIP_LIMIT = 6;

/**
 * Compact registration toolbar matching mobile `_RegistrationToolbar` +
 * `CollapsibleRegisteredCartelaChips`:
 * - Live balance / bonus badge
 * - Select multi-mode toggle chip
 * - Reshuffle button
 * - Collapsible registered `#number` chips (tapping opens bottom-sheet preview)
 */
export function RegistrationToolbar({
  walletBalance,
  remainingBalance,
  bonusBalance,
  isFreeEntry,
  canUseTickets,
  ticketBalance,
  payWithTickets,
  onPayWithTicketsChange,
  selectMode,
  onSelectModeChange,
  canSelectMore,
  onSelectBlocked,
  searchQuery = "",
  onSearchQueryChange,
  isShuffled,
  onShuffle,
  ownedCards,
  onPreviewOwned,
}: RegistrationToolbarProps) {
  const t = useTranslations("arena");
  const [chipsExpanded, setChipsExpanded] = useState(false);

  const shownBalance = selectMode && remainingBalance != null ? remainingBalance : walletBalance;
  const sortedOwned = [...ownedCards].sort((a, b) => a.cartelaNumber - b.cartelaNumber);
  const visibleOwned = chipsExpanded ? sortedOwned : sortedOwned.slice(0, COLLAPSED_CHIP_LIMIT);
  const hiddenCount = Math.max(0, sortedOwned.length - visibleOwned.length);

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-stat-pill/85 px-2.5 py-2 shadow-sm">
      {canUseTickets && (
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-0.5" role="radiogroup">
          <button
            type="button"
            role="radio"
            aria-checked={payWithTickets}
            onClick={() => {
              haptics.selection();
              onPayWithTicketsChange(true);
            }}
            className={cn(
              "flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-black tabular-nums transition",
              payWithTickets
                ? "bg-[#4C1D95] text-white dark:bg-[#F5C542] dark:text-[#0D0A14]"
                : "text-muted-foreground",
            )}
          >
            <Ticket className="h-3 w-3" />
            <span>
              {t("payWithTickets")} ({ticketBalance})
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!payWithTickets}
            onClick={() => {
              haptics.selection();
              onPayWithTicketsChange(false);
            }}
            className={cn(
              "flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-black transition",
              !payWithTickets
                ? "bg-[#4C1D95] text-white dark:bg-[#F5C542] dark:text-[#0D0A14]"
                : "text-muted-foreground",
            )}
          >
            <Wallet className="h-3 w-3" />
            <span>{t("payWithBalance")}</span>
          </button>
        </div>
      )}

      {/* Main 34px control strip */}
      <div className="flex items-center gap-1.5">
        {!isFreeEntry && (
          <div className="flex shrink-0 items-center gap-1.5">
            {bonusBalance > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-500/15 px-1.5 py-1 text-[10px] font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                <Gift className="h-3 w-3" />
                {bonusBalance}
              </span>
            )}
            {shownBalance != null && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px] font-black tabular-nums text-amber-700 dark:text-[#F5C542]">
                <Wallet className="h-3 w-3" />
                {formatEtb(Math.max(0, shownBalance))}
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          aria-disabled={!canSelectMore && !selectMode}
          onClick={() => {
            if (!canSelectMore && !selectMode) {
              haptics.notification("warning");
              onSelectBlocked?.();
              return;
            }
            haptics.selection();
            onSelectModeChange(!selectMode);
          }}
          aria-pressed={selectMode}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-black transition active:scale-95 aria-disabled:opacity-45",
            selectMode
              ? "border-[#F5C542] bg-[#4C1D95] text-white shadow-sm dark:bg-[#F5C542] dark:text-[#0D0A14]"
              : "border-border bg-card text-foreground",
          )}
        >
          {selectMode && <Check className="h-3 w-3 stroke-[3]" />}
          <span>{t("selectMode")}</span>
        </button>

        {onSearchQueryChange ? (
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              data-testid="cartela-search-input"
              className="h-8 w-full min-w-0 rounded-full border border-border bg-card pl-7 pr-6 text-xs font-bold tabular-nums text-foreground placeholder:text-muted-foreground/75 focus:border-primary focus:outline-none dark:focus:border-[#F5C542]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                aria-label={t("clearShort")}
                className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onShuffle();
          }}
          aria-label={t("shuffle")}
          title={t("shuffle")}
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition active:scale-95",
            isShuffled
              ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-[#F5C542]"
              : "border-border bg-card text-foreground",
          )}
        >
          <Shuffle className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Collapsible Registered Cartela Chips */}
      {sortedOwned.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-border/60 pt-1.5">
          <span className="mr-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
            {t("yoursShort")} ({sortedOwned.length}):
          </span>
          {visibleOwned.map((card) => (
            <button
              key={card.id}
              type="button"
              disabled={selectMode}
              onClick={() => {
                haptics.selection();
                onPreviewOwned(card);
              }}
              className="inline-flex h-6 items-center rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2 text-[10px] font-black tabular-nums text-emerald-800 transition active:scale-95 disabled:opacity-70 dark:text-emerald-200"
            >
              #{card.cartelaNumber}
            </button>
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setChipsExpanded(true)}
              className="inline-flex h-6 items-center rounded-lg border border-border bg-card px-2 text-[10px] font-black tabular-nums text-muted-foreground"
            >
              +{hiddenCount}
            </button>
          )}
          {chipsExpanded && sortedOwned.length > COLLAPSED_CHIP_LIMIT && (
            <button
              type="button"
              onClick={() => setChipsExpanded(false)}
              className="inline-flex h-6 items-center rounded-lg border border-border bg-card px-2 text-[10px] font-bold text-muted-foreground"
            >
              −
            </button>
          )}
        </div>
      )}
    </div>
  );
}

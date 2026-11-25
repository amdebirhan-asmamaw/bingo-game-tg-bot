"use client";

import { memo, useState } from "react";
import { ChevronUp, Info, LayoutGrid, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSocket } from "@/lib/socket/socket-provider";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { useSecondsUntil } from "../hooks/use-server-now";
import type { CalledBall } from "../live-state-engine";
import { InlineCallerBoard } from "./inline-caller-board";
import { BingoBall } from "./ui/bingo-ball";

import type { ArenaSortMode } from "../arena-sort";
export type { ArenaSortMode };
const SORT_MODES: readonly ArenaSortMode[] = ["smart", "lines", "manual"];

export interface StripClaimSummary {
  checkingNumbers: readonly number[];
  winnerNumbers: readonly number[];
  blockedNumbers: readonly number[];
  externalCheckingNumber?: number | null;
}

interface CalledBallStripProps {
  balls: CalledBall[];
  calledNumbersSet: ReadonlySet<number>;
  nextAutoCallAt?: string | null;
  isPaused?: boolean;
  isSyncing?: boolean;
  onResync?: () => void;
  gameInfoExpanded?: boolean;
  onToggleGameInfo?: () => void;
  sortMode?: ArenaSortMode;
  onSortModeChange?: (mode: ArenaSortMode) => void;
  showSortControls?: boolean;
  claimSummary?: StripClaimSummary;
}

const RECENT_COUNT = 8;

function NextBallCountdown({ at }: { at: string }) {
  const t = useTranslations("arena");
  const seconds = useSecondsUntil(at);
  return (
    <span className="tabular-nums text-foreground/85" aria-live="off">
      · {t("nextShort", { seconds })}
    </span>
  );
}

/**
 * Sticky live ball strip with inline 5×15 caller board & claim status chips
 * (mirrors mobile `CalledNumbersStrip` 1:1 without opening a modal dialog).
 */
export const CalledBallStrip = memo(function CalledBallStrip({
  balls,
  calledNumbersSet,
  nextAutoCallAt,
  isPaused = false,
  isSyncing = false,
  onResync,
  gameInfoExpanded = false,
  onToggleGameInfo,
  sortMode = "smart",
  onSortModeChange,
  showSortControls = false,
  claimSummary,
}: CalledBallStripProps) {
  const t = useTranslations("arena");
  const { isConnected } = useSocket();
  const [showBoard, setShowBoard] = useState(false);

  const latest = balls[balls.length - 1];
  const recent = balls.slice(-RECENT_COUNT - 1, -1).reverse();

  const hasClaimChips =
    claimSummary != null &&
    (claimSummary.checkingNumbers.length > 0 ||
      claimSummary.winnerNumbers.length > 0 ||
      claimSummary.blockedNumbers.length > 0 ||
      claimSummary.externalCheckingNumber != null);

  return (
    <div className="sticky top-12 z-30 space-y-1.5 rounded-2xl border border-live-cluster-border bg-live-cluster/95 p-2 shadow-sm backdrop-blur-md">
      {/* Top compact control bar */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 text-[10px] font-bold text-muted-foreground">
          {onToggleGameInfo && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onToggleGameInfo();
              }}
              aria-expanded={gameInfoExpanded}
              aria-label={t("gameInfo")}
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition active:scale-95",
                gameInfoExpanded
                  ? "border-amber-500/60 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                  : "border-border bg-card text-muted-foreground",
              )}
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          )}

          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              isConnected ? "bg-emerald-500" : "bg-amber-500 animate-pulse",
            )}
            aria-hidden
          />
          <span className="truncate font-extrabold tabular-nums text-foreground">
            {t("drawnShort", { count: balls.length })}
          </span>
          {isPaused ? (
            <span className="truncate font-black text-amber-600 dark:text-amber-400">
              · {t("callingPaused")}
            </span>
          ) : nextAutoCallAt ? (
            <NextBallCountdown at={nextAutoCallAt} />
          ) : null}
          {!isConnected && onResync && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onResync();
              }}
              aria-label={t("syncRound")}
              className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black text-amber-700 dark:text-amber-300"
            >
              <RefreshCw className={cn("h-2.5 w-2.5", isSyncing && "animate-spin")} />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {showSortControls && onSortModeChange && (
            <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
              {SORT_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    onSortModeChange(mode);
                  }}
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase transition",
                    sortMode === mode
                      ? "bg-[#4C1D95] text-white dark:bg-[#F5C542] dark:text-[#0D0A14]"
                      : "text-muted-foreground",
                  )}
                >
                  {mode === "manual" ? "#" : t(`sort.${mode}`)}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setShowBoard((v) => !v);
            }}
            aria-expanded={showBoard}
            aria-label={t("openBoard")}
            className={cn(
              "flex h-6 items-center gap-1 rounded-lg border px-1.5 text-[10px] font-black transition active:scale-95",
              showBoard
                ? "border-amber-500/60 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                : "border-border bg-card text-foreground",
            )}
          >
            {showBoard ? <ChevronUp className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Horizontal ball tray */}
      <div className="flex items-center gap-2.5">
        <div className="flex shrink-0 items-center">
          {latest ? (
            <BingoBall
              key={latest.order}
              number={latest.number}
              letter={latest.letter}
              size="md"
              highlight
              className="h-12 w-12 animate-in zoom-in-75 duration-200"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-border text-[9px] font-bold text-muted-foreground">
              {t("waiting")}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_82%,transparent)]">
          {recent.length === 0 ? (
            <span className="text-[11px] italic text-muted-foreground">{t("noPreviousBalls")}</span>
          ) : (
            recent.map((b) => (
              <BingoBall key={b.order} number={b.number} letter={b.letter} size="sm" className="h-8 w-8" />
            ))
          )}
        </div>
      </div>

      {/* Inline expandable 5×15 B-I-N-G-O board (NO modal!) */}
      {showBoard && (
        <InlineCallerBoard
          calledNumbersSet={calledNumbersSet}
          lastCalledNumber={latest?.number ?? null}
        />
      )}

      {/* Compact inline claim status chips (`_ClaimCartelaRow` parity) */}
      {hasClaimChips && claimSummary && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-1.5 text-[10px] font-black">
          {claimSummary.checkingNumbers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-700 dark:text-amber-300 animate-pulse">
              {t("checkingShort")}: {claimSummary.checkingNumbers.map((n) => `#${n}`).join(", ")}
            </span>
          )}
          {claimSummary.externalCheckingNumber != null && claimSummary.checkingNumbers.length === 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300 animate-pulse">
              {t("checkingOther", { number: claimSummary.externalCheckingNumber })}
            </span>
          )}
          {claimSummary.winnerNumbers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
              {t("winner")}: {claimSummary.winnerNumbers.map((n) => `#${n}`).join(", ")}
            </span>
          )}
          {claimSummary.blockedNumbers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300">
              {t("blocked")}: {claimSummary.blockedNumbers.map((n) => `#${n}`).join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
});

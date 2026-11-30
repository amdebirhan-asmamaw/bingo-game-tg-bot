"use client";

import { memo, useEffect, useRef, useState } from "react";
import { ChevronUp, Info, LayoutGrid, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { useSecondsUntil } from "../hooks/use-server-now";
import type { CalledBall } from "../live-state-engine";
import { InlineCallerBoard } from "./inline-caller-board";
import { BingoBall } from "./ui/bingo-ball";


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
  claimSummary?: StripClaimSummary;
  onWinnerCartelaTapped?: (cartelaNumber: number) => void;
  replayMode?: boolean;
  lockExpanded?: boolean;
  sticky?: boolean;
}

/**
 * Splits ascending `balls` into the latest drawn ball and all earlier balls in
 * newest-to-oldest order (matching mobile `CalledNumbersStrip` all the way to ball #1).
 */
export function splitCalledBallsForStrip(balls: readonly CalledBall[]): {
  latest: CalledBall | null;
  recent: CalledBall[];
} {
  if (balls.length === 0) {
    return { latest: null, recent: [] };
  }
  const ordered = [...balls].reverse();
  return {
    latest: ordered[0],
    recent: ordered.slice(1),
  };
}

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
  claimSummary,
  onWinnerCartelaTapped,
  replayMode = false,
  lockExpanded = false,
  sticky = true,
}: CalledBallStripProps) {
  const t = useTranslations("arena");
  const isConnected = useSocketConnected();
  const [showBoard, setShowBoard] = useState(lockExpanded);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const { latest, recent } = splitCalledBallsForStrip(balls);
  const boardExpanded = lockExpanded || showBoard;

  // Keep the newest previous balls visible at the front whenever a new ball arrives.
  useEffect(() => {
    // Next frame: don't force a synchronous layout right after the cards re-rendered.
    const id = requestAnimationFrame(() => {
      if (scrollRef.current && scrollRef.current.scrollLeft !== 0) scrollRef.current.scrollLeft = 0;
    });
    return () => cancelAnimationFrame(id);
  }, [latest?.order]);

  const hasClaimChips =
    claimSummary != null &&
    (claimSummary.checkingNumbers.length > 0 ||
      claimSummary.winnerNumbers.length > 0 ||
      claimSummary.blockedNumbers.length > 0 ||
      claimSummary.externalCheckingNumber != null);

  return (
    <div
      className={cn(
        "space-y-1.5 rounded-2xl border border-live-cluster-border bg-live-cluster p-2 shadow-sm",
        sticky && "sticky top-12 z-30",
      )}
    >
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

          {!replayMode && (
            <span
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                isConnected ? "bg-emerald-500" : "bg-amber-500 animate-pulse",
              )}
              aria-hidden
            />
          )}
          <span className="truncate font-extrabold tabular-nums text-foreground">
            {t("drawnShort", { count: balls.length })}
          </span>
          {!replayMode &&
            (isPaused ? (
              <span className="truncate font-black text-amber-600 dark:text-amber-400">
                · {t("callingPaused")}
              </span>
            ) : nextAutoCallAt ? (
              <NextBallCountdown at={nextAutoCallAt} />
            ) : null)}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!replayMode && onResync && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => {
                haptics.selection();
                onResync();
              }}
              aria-label={t("syncRound")}
              className={cn(
                "flex h-6 w-6 items-center justify-center rounded-lg border transition active:scale-95 disabled:opacity-60",
                !isConnected
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
            </button>
          )}

          {!lockExpanded && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setShowBoard((v) => !v);
              }}
              aria-expanded={boardExpanded}
              aria-label={t("openBoard")}
              className={cn(
                "flex h-6 items-center gap-1 rounded-lg border px-1.5 text-[10px] font-black transition active:scale-95",
                boardExpanded
                  ? "border-amber-500/60 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                  : "border-border bg-card text-foreground",
              )}
            >
              {boardExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <LayoutGrid className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Swap between horizontal ball tray and inline 5×15 B-I-N-G-O board (mobile parity) */}
      {boardExpanded ? (
        <InlineCallerBoard
          calledNumbersSet={calledNumbersSet}
          lastCalledNumber={latest?.number ?? null}
        />
      ) : (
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

          <div
            ref={scrollRef}
            data-testid="called-balls-scroll"
            className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x pr-6 [mask-image:linear-gradient(to_right,black_82%,transparent)]"
          >
            {recent.length === 0 ? (
              <span className="text-[11px] italic text-muted-foreground">{t("noPreviousBalls")}</span>
            ) : (
              recent.map((b) => (
                <BingoBall key={b.order} number={b.number} letter={b.letter} size="sm" className="h-8 w-8" />
              ))
            )}
          </div>
        </div>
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
          {claimSummary.winnerNumbers.length > 0 &&
            (onWinnerCartelaTapped ? (
              <span className="inline-flex flex-wrap items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                <span>{t("winner")}:</span>
                {claimSummary.winnerNumbers.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      onWinnerCartelaTapped(n);
                    }}
                    className="rounded-full bg-emerald-600/20 px-1.5 py-0.25 underline-offset-2 hover:underline active:scale-95"
                  >
                    #{n}
                  </button>
                ))}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                {t("winner")}: {claimSummary.winnerNumbers.map((n) => `#${n}`).join(", ")}
              </span>
            ))}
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

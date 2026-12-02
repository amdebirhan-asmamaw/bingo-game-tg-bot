"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Spinner } from "@/components/ui/spinner";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { BingoBoard } from "@/components/game/bingo-board";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import { orderWinnerResults } from "../chain-round-results";
import { buildCartelaPatternOverlay } from "../patterns/cartela-pattern-overlay";
import { CartelaPatternOverlaySvg } from "../patterns/components/cartela-pattern-overlay-svg";
import type { SessionWinnerResult } from "../games.types";
import { resolveWinnerPatternCells, type WinnerPatternContext } from "../winner-pattern-cells";

const MAX_PAGER_DOTS = 10;

function WinnerBoard({ result, context }: { result: SessionWinnerResult; context: WinnerPatternContext }) {
  const t = useTranslations("arena");
  const cells = useMemo(() => flattenCartelaMatrix(result.matrix), [result.matrix]);
  const { ruleKey, calledBalls } = context;
  const patternList = useMemo(
    () => resolveWinnerPatternCells(result, { ruleKey, calledBalls }),
    [result, ruleKey, calledBalls],
  );
  const pattern = useMemo(() => new Set(patternList), [patternList]);
  const overlay = useMemo(
    () => buildCartelaPatternOverlay(result.completedPatterns, patternList),
    [result.completedPatterns, patternList],
  );
  return (
    <BingoBoard
      className="mx-auto w-full max-w-[230px]"
      cells={cells}
      freeLabel={t("free")}
      stateOf={(idx) =>
        idx === result.winningBallCellIndex
          ? "ball"
          : pattern.has(idx)
            ? "pattern"
            : idx === FREE_CELL_INDEX
              ? "free"
              : "plain"
      }
      overlay={<CartelaPatternOverlaySvg overlay={overlay} />}
    />
  );
}

/**
 * Winning cartelas of one round (mobile `showWinnerCartelaDialog`): details of the card
 * in view, a tappable `#N` strip, a swipeable board track with chevrons, a count and
 * dots. Selection is keyed by card id, so rows arriving later never reset it.
 * `pendingNumbers` are winners whose board hasn't loaded yet — still tappable to trigger
 * a refetch and show a loading card until their row arrives.
 */
export function WinnerBoardsPager({
  results,
  context = {},
  pendingNumbers = [],
  initialCartelaNumber = null,
  isLoading = false,
  onPendingChipTap,
  onUserInteract,
}: {
  results: readonly SessionWinnerResult[];
  context?: WinnerPatternContext;
  pendingNumbers?: readonly number[];
  initialCartelaNumber?: number | null;
  isLoading?: boolean;
  onPendingChipTap?: (cartelaNumber: number) => void;
  onUserInteract?: () => void;
}) {
  const t = useTranslations("arena");
  const tCommon = useTranslations();
  const ordered = useMemo(() => orderWinnerResults(results), [results]);
  const [selection, setSelection] = useState<
    { type: "id"; id: string } | { type: "pending"; number: number } | null
  >(null);
  const [prevInitialCartela, setPrevInitialCartela] = useState<number | null>(initialCartelaNumber);
  if (prevInitialCartela !== initialCartelaNumber) {
    setPrevInitialCartela(initialCartelaNumber);
    setSelection(null);
  }
  const trackRef = useRef<HTMLDivElement>(null);

  const pendingCandidate =
    selection?.type === "pending"
      ? selection.number
      : selection == null &&
          initialCartelaNumber != null &&
          !ordered.some((r) => r.cartelaNumber === initialCartelaNumber) &&
          pendingNumbers.includes(initialCartelaNumber)
        ? initialCartelaNumber
        : null;
  const activePendingMatch =
    pendingCandidate != null ? ordered.find((r) => r.cartelaNumber === pendingCandidate) : undefined;
  const initialMatch =
    selection == null && initialCartelaNumber != null
      ? ordered.find((r) => r.cartelaNumber === initialCartelaNumber)
      : undefined;

  const resolvedSelectedId =
    selection?.type === "id"
      ? selection.id
      : (activePendingMatch?.gameCartelaId ?? initialMatch?.gameCartelaId ?? null);

  const found = ordered.findIndex((r) => r.gameCartelaId === resolvedSelectedId);
  const index = found >= 0 ? found : 0;
  const count = ordered.length;
  const pendingSelected = pendingCandidate;
  const showingPendingBoard =
    pendingSelected != null &&
    !activePendingMatch &&
    (pendingNumbers.includes(pendingSelected) || count === 0);

  // Keep the track on the selected card (chip tap, chevron, or rows arriving later).
  useEffect(() => {
    if (showingPendingBoard) return;
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    if (Math.round(track.scrollLeft / track.clientWidth) !== index) {
      track.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
    }
  }, [index, count, showingPendingBoard]);

  const goTo = (next: number) => {
    onUserInteract?.();
    const target = ordered[Math.max(0, Math.min(count - 1, next))];
    if (target) {
      setSelection({ type: "id", id: target.gameCartelaId });
    }
  };

  // A swipe settles on a snap point: adopt the card in view.
  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const inView = ordered[Math.round(track.scrollLeft / track.clientWidth)];
    if (inView && inView.gameCartelaId !== ordered[index]?.gameCartelaId) {
      onUserInteract?.();
      setSelection({ type: "id", id: inView.gameCartelaId });
    }
  };

  if (count === 0 && pendingNumbers.length === 0) {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
          <Spinner className="size-6" />
          <span>{t("loadingWinner")}</span>
        </div>
      );
    }
    return <p className="py-6 text-center text-xs text-muted-foreground">{t("noWinnerTitle")}</p>;
  }

  const current = ordered[index];

  return (
    <div className="space-y-2.5">
      {/* Details of the card in view */}
      {showingPendingBoard || !current ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface-raised px-3 py-2 text-xs">
          <span className="font-black tabular-nums">
            {t("winningCartelaNumber", { number: pendingSelected ?? pendingNumbers[0] })}
          </span>
          <span className="text-[11px] font-bold text-muted-foreground">{t("loadingWinner")}</span>
        </div>
      ) : (
        <div className="space-y-1 rounded-2xl border border-border bg-surface-raised px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-black tabular-nums">
              {t("winningCartelaNumber", { number: current.cartelaNumber })}
              {current.isMine && <span className="ml-1 text-emerald-600 dark:text-emerald-400">· {t("yours")}</span>}
            </span>
            <span className="shrink-0 font-black tabular-nums text-amber-600 dark:text-[#F5C542]">
              {t("prizeLabel")}: {formatEtb(current.amount)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="tabular-nums">{current.phoneNumber ?? ""}</span>
            {current.lastCalledNumber && (
              <span>
                {t("winningBall")}:{" "}
                <strong className="text-amber-600 dark:text-[#F5C542]">
                  {current.lastCalledNumber.letter}-{current.lastCalledNumber.number}
                </strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* #N strip: every winner of the round (loaded or pending), tap to jump */}
      {count + pendingNumbers.length > 1 && (
        <div className="space-y-1">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {ordered.map((r, i) => (
              <button
                key={r.gameCartelaId}
                type="button"
                onClick={() => {
                  haptics.selection();
                  goTo(i);
                }}
                aria-pressed={!showingPendingBoard && i === index}
                className={cn(
                  "shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-black tabular-nums transition active:scale-95",
                  !showingPendingBoard && i === index
                    ? "border-[#F5C542] bg-[#F5C542] text-[#2B0A57]"
                    : r.isMine
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-border bg-card text-foreground",
                )}
              >
                #{r.cartelaNumber}
              </button>
            ))}
            {pendingNumbers.map((n) => {
              const isActivePending = showingPendingBoard && pendingSelected === n;
              return (
                <button
                  key={`pending-${n}`}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    onUserInteract?.();
                    setSelection({ type: "pending", number: n });
                    onPendingChipTap?.(n);
                  }}
                  aria-pressed={isActivePending}
                  title={t("loadingWinner")}
                  className={cn(
                    "shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-black tabular-nums transition active:scale-95",
                    isActivePending
                      ? "border-[#F5C542] bg-[#F5C542] text-[#2B0A57]"
                      : "border-dashed border-amber-500/50 bg-amber-500/10 text-foreground animate-pulse",
                  )}
                >
                  #{n}
                </button>
              );
            })}
          </div>
          {count > 1 && <p className="text-[10px] text-muted-foreground">{t("swipeWinnersHint")}</p>}
        </div>
      )}

      {/* Swipeable boards or loading state for a pending co-winner */}
      {showingPendingBoard || !current ? (
        <div className="mx-auto flex h-[230px] w-full max-w-[230px] flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-border bg-surface-raised text-xs text-muted-foreground">
          <Spinner className="size-6" />
          <span className="px-3 text-center font-semibold">{t("loadingWinner")}</span>
          {onPendingChipTap && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onUserInteract?.();
                onPendingChipTap(pendingSelected ?? pendingNumbers[0] ?? 0);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1 text-[11px] font-black text-foreground active:scale-95"
            >
              <RefreshCw className="h-3 w-3" />
              {tCommon("retry")}
            </button>
          )}
        </div>
      ) : (
        <div className="relative">
          <div
            ref={trackRef}
            onScroll={handleScroll}
            className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
          >
            {ordered.map((r) => (
              <div key={r.gameCartelaId} className="w-full shrink-0 snap-center px-7">
                <WinnerBoard result={r} context={context} />
              </div>
            ))}
          </div>
          {count > 1 && (
            <>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => goTo(index - 1)}
                aria-label={t("previous")}
                className="absolute left-0 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/95 shadow-sm disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={index >= count - 1}
                onClick={() => goTo(index + 1)}
                aria-label={t("next")}
                className="absolute right-0 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/95 shadow-sm disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Count + dots */}
      {!showingPendingBoard && count > 1 && (
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-xs font-black tabular-nums">
            {index + 1} / {count}
          </span>
          {count <= MAX_PAGER_DOTS && (
            <div className="flex items-center gap-1">
              {ordered.map((r, i) => (
                <button
                  key={r.gameCartelaId}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`#${r.cartelaNumber}`}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-200",
                    i === index ? "w-2.5 bg-[#F5C542]" : "w-1.5 bg-muted-foreground/35",
                  )}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

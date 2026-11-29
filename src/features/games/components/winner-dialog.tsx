"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Award, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";
import { CURRENCY } from "@/lib/utils/money.util";
import {
  useBigGameSlotRoundWinnersQuery,
  useChainRoundsQuery,
  useChainRoundWinnersQuery,
} from "../games.queries";
import { orderWinnerResults } from "../chain-round-results";
import type { SessionWinnerResult } from "../games.types";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { buildCartelaPatternOverlay } from "../patterns/cartela-pattern-overlay";
import { CartelaPatternOverlaySvg } from "../patterns/components/cartela-pattern-overlay-svg";
import { resolveWinnerPatternCells, type WinnerPatternContext } from "../winner-pattern-cells";

interface WinnerDialogProps {
  results: SessionWinnerResult[];
  sessionId?: string;
  slotId?: string | null;
  isChainGame?: boolean;
  isBigGame?: boolean;
  /** Open straight on one round's winning card(s) (chain / big game). */
  initialRound?: number | null;
  /** Overrides the sheet title (e.g. "Round 2 winners"). */
  title?: string;
  /** Overrides the sheet subtitle (e.g. "Round 2 of 3"). */
  subtitle?: string;
  /** Round winners whose board row hasn't arrived yet. */
  pendingNumbers?: readonly number[];
  /** Close automatically at this time (auto-shown round winners). */
  autoCloseAt?: string | null;
  /** Rule of `results`' round: used to rebuild the pattern if the server sent none. */
  ruleKey?: string | null;
  /** Session called balls: the pattern fallback uses those up to the winning ball. */
  calledBalls?: WinnerPatternContext["calledBalls"];
  onClose: () => void;
}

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
    <div className="mx-auto w-full max-w-[230px]">
      <div className="mb-1 grid grid-cols-5 gap-[3px]">
        {BINGO_LETTERS.map((l) => (
          <div
            key={l}
            className="flex h-5 items-center justify-center rounded text-[11px] font-black"
            style={{ color: BINGO_COLUMN_COLORS[l], backgroundColor: `${BINGO_COLUMN_COLORS[l]}29` }}
          >
            {l}
          </div>
        ))}
      </div>
      <div className="relative">
        <div className="grid grid-cols-5 gap-[3px]">
          {cells.map((num, idx) => {
            const isFree = idx === FREE_CELL_INDEX;
            const isBall = idx === result.winningBallCellIndex;
            return (
              <div
                key={idx}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-md text-[11px] font-bold tabular-nums",
                  isBall
                    ? "bg-[#F5C542] text-[#2B0A57] ring-1 ring-amber-600 font-black"
                    : pattern.has(idx)
                      ? "bg-emerald-600 text-white"
                      : isFree
                        ? "bg-emerald-600/30 text-emerald-800 dark:text-emerald-200"
                        : "border border-border bg-surface-raised text-muted-foreground",
                )}
              >
                {isFree ? <span className="text-[8px] font-black">{t("free")}</span> : num}
              </div>
            );
          })}
        </div>
        <CartelaPatternOverlaySvg overlay={overlay} />
      </div>
    </div>
  );
}

/**
 * Winning cartelas of one round (mobile `showWinnerCartelaDialog`): details of the card
 * in view, a tappable `#N` strip, a swipeable board track with chevrons, a count and
 * dots. Selection is keyed by card id, so rows arriving later never reset it.
 * `pendingNumbers` are winners whose board hasn't loaded yet (shown in the strip).
 */
function WinnerBoardsPager({
  results,
  context = {},
  pendingNumbers = [],
}: {
  results: readonly SessionWinnerResult[];
  context?: WinnerPatternContext;
  pendingNumbers?: readonly number[];
}) {
  const t = useTranslations("arena");
  const ordered = useMemo(() => orderWinnerResults(results), [results]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const found = ordered.findIndex((r) => r.gameCartelaId === selectedId);
  const index = found >= 0 ? found : 0;
  const count = ordered.length;

  // Keep the track on the selected card (chip tap, chevron, or rows arriving later).
  useEffect(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    if (Math.round(track.scrollLeft / track.clientWidth) !== index) {
      track.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
    }
  }, [index, count]);

  const goTo = (next: number) => {
    const target = ordered[Math.max(0, Math.min(count - 1, next))];
    if (target) setSelectedId(target.gameCartelaId);
  };

  // A swipe settles on a snap point: adopt the card in view.
  const handleScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const inView = ordered[Math.round(track.scrollLeft / track.clientWidth)];
    if (inView && inView.gameCartelaId !== ordered[index]?.gameCartelaId) setSelectedId(inView.gameCartelaId);
  };

  if (count === 0) {
    return <p className="py-6 text-center text-xs text-muted-foreground">{t("noWinnerTitle")}</p>;
  }
  const current = ordered[index];

  return (
    <div className="space-y-2.5">
      {/* Details of the card in view */}
      <div className="space-y-1 rounded-2xl border border-border bg-surface-raised px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-black tabular-nums">
            {t("winningCartelaNumber", { number: current.cartelaNumber })}
            {current.isMine && <span className="ml-1 text-emerald-600 dark:text-emerald-400">· {t("yours")}</span>}
          </span>
          <span className="shrink-0 font-black tabular-nums text-amber-600 dark:text-[#F5C542]">
            {t("prizeLabel")}: {current.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} {CURRENCY}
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

      {/* #N strip: every winner of the round, tap to jump */}
      {count + pendingNumbers.length > 1 && (
        <div className="space-y-1">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {ordered.map((r, i) => (
              <button
                key={r.gameCartelaId}
                type="button"
                onClick={() => goTo(i)}
                aria-pressed={i === index}
                className={cn(
                  "shrink-0 rounded-lg border px-2 py-0.5 text-[11px] font-black tabular-nums transition active:scale-95",
                  i === index
                    ? "border-[#F5C542] bg-[#F5C542] text-[#2B0A57]"
                    : r.isMine
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-border bg-card text-foreground",
                )}
              >
                #{r.cartelaNumber}
              </button>
            ))}
            {pendingNumbers.map((n) => (
              <span
                key={`pending-${n}`}
                title={t("loadingWinner")}
                className="shrink-0 animate-pulse rounded-lg border border-dashed border-border px-2 py-0.5 text-[11px] font-black tabular-nums text-muted-foreground"
              >
                #{n}
              </span>
            ))}
          </div>
          {count > 1 && <p className="text-[10px] text-muted-foreground">{t("swipeWinnersHint")}</p>}
        </div>
      )}

      {/* Swipeable boards */}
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

      {/* Count + dots */}
      {count > 1 && (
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

/** Dots only while they stay readable; beyond this the count says it all. */
const MAX_PAGER_DOTS = 10;

interface RoundEntry {
  roundIndex: number;
  prizeAmount: number;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  winnerResults: SessionWinnerResult[];
}

function RoundTitle({ round }: { round: RoundEntry }) {
  const t = useTranslations("arena");
  const locale = useLocale();
  return (
    <span className="min-w-0 truncate">
      {t("roundNumber", { round: round.roundIndex })}
      {round.gameRuleKey && (
        <span className="ml-1 font-bold text-muted-foreground">
          · {getLocalizedRuleName(round.gameRuleKey, locale, round.gameRuleName)}
        </span>
      )}
    </span>
  );
}

/**
 * Bottom-sheet winning boards viewer (never a forced popup). "Round winners" shows the
 * latest result; "All Rounds" lists every decided chain / big-game round, each with a
 * View action that opens that round's winning card(s) — mobile `AllRoundsWinnerCards`.
 */
export function WinnerDialog({
  results,
  sessionId,
  slotId,
  isChainGame = false,
  isBigGame = false,
  initialRound = null,
  title,
  subtitle,
  pendingNumbers = [],
  autoCloseAt = null,
  ruleKey = null,
  calledBalls = null,
  onClose,
}: WinnerDialogProps) {
  // Parents re-render on every ball; keep the timer keyed on the deadline only.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!autoCloseAt) return;
    const ms = new Date(autoCloseAt).getTime() - Date.now();
    const id = setTimeout(() => onCloseRef.current(), Math.max(0, Number.isFinite(ms) ? ms : 0));
    return () => clearTimeout(id);
  }, [autoCloseAt]);

  const t = useTranslations("arena");
  const [tab, setTab] = useState<"round" | "allRounds">(
    initialRound != null || results.length === 0 ? "allRounds" : "round",
  );
  const [viewRound, setViewRound] = useState<number | null>(initialRound);

  const { data: chainWinners } = useChainRoundWinnersQuery(sessionId, Boolean(isChainGame && sessionId));
  const { data: bigGameWinners } = useBigGameSlotRoundWinnersQuery(
    slotId ?? undefined,
    Boolean(isBigGame && slotId),
  );
  // `round-winners` carries no rule; the chain plan names each round's pattern.
  const { data: chainPlan } = useChainRoundsQuery(sessionId, Boolean(isChainGame && sessionId));
  const allRounds: RoundEntry[] = useMemo(() => {
    const rounds: RoundEntry[] =
      (isChainGame ? chainWinners?.rounds : isBigGame ? bigGameWinners?.rounds : null) ?? [];
    return rounds.map((round) => {
      if (round.gameRuleKey || !chainPlan) return round;
      const plan = chainPlan.find((p) => p.roundIndex === round.roundIndex);
      return plan
        ? {
            ...round,
            gameRuleKey: plan.gameRule?.key ?? plan.gameRuleKey,
            gameRuleName: plan.gameRule?.name ?? plan.gameRuleName,
          }
        : round;
    });
  }, [isChainGame, isBigGame, chainWinners, bigGameWinners, chainPlan]);
  const hasAllRounds = allRounds.length > 0;
  const selectedRound = viewRound != null ? allRounds.find((r) => r.roundIndex === viewRound) : undefined;

  if (results.length === 0 && !hasAllRounds) return null;
  const iWon = results.some((r) => r.isMine) || Boolean(selectedRound?.winnerResults.some((r) => r.isMine));
  const showTabs = hasAllRounds && results.length > 0;
  const showAllRounds = hasAllRounds && (tab === "allRounds" || results.length === 0);

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={title ?? (iWon ? t("youWon") : t("roundWinners"))}
      subtitle={
        subtitle ?? (!showAllRounds && results.length > 1 ? t("splitWin", { count: results.length }) : undefined)
      }
    >
      <div className="space-y-3">
        {showTabs && (
          <div className="flex rounded-xl border border-border bg-surface-raised p-1">
            <button
              type="button"
              onClick={() => setTab("round")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "round" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {t("roundWinners")}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("allRounds");
                setViewRound(null);
              }}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "allRounds" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {t("allRoundsCount", { count: allRounds.length })}
            </button>
          </div>
        )}

        {showAllRounds ? (
          selectedRound ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setViewRound(null)}
                className="inline-flex items-center gap-1 text-[11px] font-black text-muted-foreground active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t("allRoundsCount", { count: allRounds.length })}
              </button>
              <div className="flex items-center justify-between gap-2 text-xs font-black">
                <RoundTitle round={selectedRound} />
                <span className="shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]">
                  {selectedRound.prizeAmount.toLocaleString()} {CURRENCY}
                </span>
              </div>
              <WinnerBoardsPager
                key={selectedRound.roundIndex}
                results={selectedRound.winnerResults}
                context={{ ruleKey: selectedRound.gameRuleKey, calledBalls }}
              />
            </div>
          ) : (
            <div className="space-y-2">
              {allRounds.map((round) => {
                const hasWinners = round.winnerResults.length > 0;
                return (
                  <div
                    key={round.roundIndex}
                    className="space-y-1.5 rounded-2xl border border-border bg-surface-raised p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-black">
                      <RoundTitle round={round} />
                      <span className="shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]">
                        {round.prizeAmount.toLocaleString()} {CURRENCY}
                      </span>
                    </div>
                    {!hasWinners ? (
                      <p className="text-[11px] text-muted-foreground">{t("noWinnerTitle")}</p>
                    ) : (
                      <div className="flex items-stretch gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          {round.winnerResults.map((w) => (
                            <div
                              key={w.gameCartelaId}
                              className="flex items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1 text-[11px]"
                            >
                              <span className="flex min-w-0 items-center gap-1 truncate font-bold tabular-nums">
                                <Award className="h-3 w-3 shrink-0 text-amber-500" />#{w.cartelaNumber}
                                {w.isMine ? ` (${t("yours")})` : w.phoneNumber ? ` · ${w.phoneNumber}` : ""}
                              </span>
                              <span className="shrink-0 font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                                {w.amount.toLocaleString()} {CURRENCY}
                              </span>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewRound(round.roundIndex)}
                          aria-label={t("viewWinningCard")}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#F5C542] px-3 text-[11px] font-black text-[#2B0A57] active:scale-95"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t("view")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <WinnerBoardsPager results={results} context={{ ruleKey, calledBalls }} pendingNumbers={pendingNumbers} />
        )}
      </div>
    </BottomSheet>
  );
}

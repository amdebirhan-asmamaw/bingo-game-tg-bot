"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Award, CheckCircle2, ChevronDown, ChevronUp, Eye, Layers } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import { chainPrizeSummary } from "../../chain-prizes";
import { isTerminalStatus } from "../../games.mappers";
import { LIVE_WINNER_SCOPE, TERMINAL_WINNER_SCOPE, useChainRoundsQuery, useChainRoundWinnersQuery } from "../../games.queries";
import type { ChainRoundResult, GameSession } from "../../games.types";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";
import { GameCompactInfoBar } from "./game-compact-info-bar";

// Opened on tap only: keep it (and its pattern previews) out of the live bundle.
const ChainRoundsSheet = dynamic(() => import("./chain-rounds-sheet").then((m) => m.ChainRoundsSheet), {
  ssr: false,
});

interface CollapsibleLiveTopSectionProps {
  session: GameSession;
  ruleKey: string;
  ruleName: string;
  myRegisteredCount: number;
  totalRegisteredCount?: number | null;
  expanded: boolean;
  lastFinishedChainRound?: ChainRoundEvent | null;
  /** Open the winning card(s) of a decided chain round, optionally focused on one cartela. */
  onViewRound?: (roundIndex: number, cartelaNumber?: number) => void;
}

/**
 * Live Play top section (mirrors mobile `CollapsibleLiveTopSection`):
 * - The `NOW PLAYING · rule | PRIZE | REG` bar is always visible so players know the pattern
 * - The `CalledBallStrip` info button (`expanded`) opens the chain round plan
 * - Decided chain rounds (and every individual winner chip) can be tapped to view their winning card(s)
 */
export function CollapsibleLiveTopSection({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
  totalRegisteredCount,
  expanded,
  lastFinishedChainRound,
  onViewRound,
}: CollapsibleLiveTopSectionProps) {
  const locale = useLocale();
  const t = useTranslations("arena");
  const [chainExpanded, setChainExpanded] = useState(false);
  const [roundsSheetOpen, setRoundsSheetOpen] = useState(false);

  const isChain = Boolean(session.isChainGame);
  const isTerminal = isTerminalStatus(session.status);
  const roundCount = Math.max(1, session.roundCount ?? 1);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const { data: fetchedRounds = [] } = useChainRoundsQuery(session.id, isChain);
  const { data: chainWinners } = useChainRoundWinnersQuery(
    session.id,
    Boolean(isChain && (isTerminal || ((chainExpanded || expanded) && currentRound > 1))),
    isTerminal ? TERMINAL_WINNER_SCOPE : LIVE_WINNER_SCOPE,
  );
  const prizes = isChain ? chainPrizeSummary(session, fetchedRounds) : null;

  // Merge `chainRounds`, `session.roundResults`, and `chainWinners` so decided rounds
  // (including R2 and R3 on terminal finish) never go missing if one endpoint lagged.
  const mergedRounds = useMemo<ChainRoundResult[]>(() => {
    if (!isChain) return [];
    const byRound = new Map<number, ChainRoundResult>();
    const seed = (list: readonly ChainRoundResult[] | undefined) => {
      if (!list) return;
      for (const r of list) byRound.set(r.roundIndex, r);
    };
    seed(session.roundResults);
    seed(fetchedRounds);

    if (chainWinners?.rounds) {
      for (const rw of chainWinners.rounds) {
        const existing = byRound.get(rw.roundIndex);
        const mappedWinners = rw.winnerResults.map((w) => ({
          gameCartelaId: w.gameCartelaId,
          cartelaNumber: w.cartelaNumber,
          amount: w.amount,
          owner: w.isMine ? ("ME" as const) : ("OTHER" as const),
        }));
        byRound.set(rw.roundIndex, {
          roundIndex: rw.roundIndex,
          gameRuleKey: existing?.gameRule?.key ?? existing?.gameRuleKey ?? rw.gameRuleKey ?? null,
          gameRuleName: existing?.gameRule?.name ?? existing?.gameRuleName ?? rw.gameRuleName ?? null,
          gameRule: existing?.gameRule ?? null,
          prizeAmount: existing?.prizeAmount ?? rw.prizeAmount,
          outcome: rw.outcome ?? rw.status,
          state: rw.outcome ?? (rw.winnerResults.length > 0 ? "WON" : rw.status),
          isDecided: true,
          winners: mappedWinners.length > 0 ? mappedWinners : (existing?.winners ?? []),
        });
      }
    }

    return [...byRound.values()].sort((a, b) => a.roundIndex - b.roundIndex);
  }, [isChain, session.roundResults, fetchedRounds, chainWinners]);

  const decidedRounds = useMemo(
    () => mergedRounds.filter((r) => r.isDecided !== false && (r.state === "WON" || r.state === "FORFEITED" || r.state === "NO_WINNER" || (r.winners && r.winners.length > 0) || (isTerminal && r.roundIndex <= currentRound))),
    [mergedRounds, isTerminal, currentRound],
  );

  return (
    <div className="space-y-1.5">
      <GameCompactInfoBar
        session={session}
        ruleKey={ruleKey}
        ruleName={ruleName}
        myRegisteredCount={myRegisteredCount}
        totalRegisteredCount={totalRegisteredCount}
        variant="livePlay"
        onViewRound={onViewRound}
      />

      {isChain && (
        <div className="rounded-xl border border-purple-500/30 bg-live-cluster px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setChainExpanded((v) => !v);
            }}
            aria-expanded={chainExpanded || expanded}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-amber-400" />
              <span className="truncate text-[11px] font-black text-foreground">
                {t("category.CHAIN_GAME")} · {t("roundOf", { index: currentRound, count: roundCount })}
              </span>
              {lastFinishedChainRound && !(chainExpanded || expanded) && lastFinishedChainRound.winners.length > 0 && (
                <span className="truncate text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  · R{lastFinishedChainRound.finishedRoundIndex ?? currentRound - 1}:{" "}
                  {lastFinishedChainRound.winners.map((w) => `#${w.cartelaNumber}`).join(", ")}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 text-[11px] font-black text-amber-600 dark:text-amber-400 tabular-nums">
              <span>{formatEtb(prizes?.currentRound ?? 0)}</span>
              {chainExpanded || expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </div>
          </button>

          {(chainExpanded || expanded) && (
            <div className="mt-2 space-y-1.5 border-t border-border/70 pt-2 animate-in fade-in-0 duration-150">
              <div className="grid grid-cols-5 gap-1">
                {Array.from({ length: roundCount }, (_, idx) => {
                  const rNum = idx + 1;
                  const entry = mergedRounds.find((r) => r.roundIndex === rNum);
                  const stateUpper = String(entry?.state ?? entry?.outcome ?? "").toUpperCase();
                  const decided =
                    entry != null &&
                    (entry.isDecided === true ||
                      stateUpper === "WON" ||
                      stateUpper === "FORFEITED" ||
                      stateUpper === "NO_WINNER");
                  // FINISHED means the final round was won, so every round was played to a win;
                  // never infer it from `currentRound`, which may lag behind the terminal event.
                  const isEndedRound = isTerminal && (session.status === "FINISHED" || decided);
                  const done = decided || isEndedRound || rNum < currentRound;
                  const current = !isTerminal && rNum === currentRound && !decided;
                  const stepPrize = prizes?.perRound[idx] ?? entry?.prizeAmount ?? session.roundPrizes?.[idx];
                  return (
                    <button
                      type="button"
                      key={rNum}
                      onClick={() => {
                        haptics.selection();
                        setRoundsSheetOpen(true);
                      }}
                      aria-label={`R${rNum}`}
                      className={cn(
                        "rounded-lg border px-1.5 py-1 text-center text-[9px] font-black tabular-nums active:scale-95",
                        current
                          ? "border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          : done
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-border bg-card text-muted-foreground",
                      )}
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        {done && <CheckCircle2 className="h-2.5 w-2.5" />}
                        <span>R{rNum}</span>
                      </div>
                      {stepPrize !== undefined && (
                        <p className="truncate text-[8px] opacity-80">{Number(stepPrize).toLocaleString()}</p>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setRoundsSheetOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-700 active:scale-[0.99] dark:text-amber-300"
              >
                <span>{t("chainTotalPrize", { amount: formatEtb(prizes?.total ?? 0) })}</span>
                <span className="text-[9px] font-bold text-muted-foreground">{t("chainRulesAndPrizes")} →</span>
              </button>

              {decidedRounds.map((res) => {
                const hasWinners = Boolean(res.winners && res.winners.length > 0);
                return (
                  <div key={res.roundIndex} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="flex min-w-0 items-center gap-1 truncate text-muted-foreground">
                      <Award className="h-3 w-3 shrink-0 text-amber-500" />
                      R{res.roundIndex} ·{" "}
                      {getLocalizedRuleName(
                        res.gameRule?.key ?? res.gameRuleKey,
                        locale,
                        res.gameRule?.name ?? res.gameRuleName,
                      )}
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center justify-end gap-1 font-black text-foreground tabular-nums">
                      {hasWinners ? (
                        res.winners!.map((w) =>
                          onViewRound ? (
                            <button
                              key={w.gameCartelaId ?? w.cartelaNumber}
                              type="button"
                              onClick={() => {
                                haptics.selection();
                                onViewRound(res.roundIndex, w.cartelaNumber);
                              }}
                              aria-label={`${t("viewWinningCard")} #${w.cartelaNumber}`}
                              className="rounded-md border border-amber-500/40 bg-card px-1.5 py-0.5 text-[10px] font-black text-foreground active:scale-95"
                            >
                              #{w.cartelaNumber}
                            </button>
                          ) : (
                            <span key={w.gameCartelaId ?? w.cartelaNumber}>#{w.cartelaNumber}</span>
                          ),
                        )
                      ) : (
                        <span className="text-muted-foreground">{t("noWinnerTitle")}</span>
                      )}
                      {hasWinners && onViewRound && (
                        <button
                          type="button"
                          onClick={() => {
                            haptics.selection();
                            onViewRound(res.roundIndex);
                          }}
                          className="inline-flex items-center gap-0.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[9px] font-black text-foreground active:scale-95"
                        >
                          <Eye className="h-2.5 w-2.5" />
                          {t("view")}
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {isChain && roundsSheetOpen && (
        <ChainRoundsSheet
          session={session}
          open
          onClose={() => setRoundsSheetOpen(false)}
          onViewRound={
            onViewRound
              ? (roundIndex, cartelaNumber) => {
                  setRoundsSheetOpen(false);
                  onViewRound(roundIndex, cartelaNumber);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

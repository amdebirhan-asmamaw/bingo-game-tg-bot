"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Award, CheckCircle2, ChevronDown, ChevronUp, Eye, Layers } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import { useChainRoundsQuery } from "../../games.queries";
import type { GameSession } from "../../games.types";
import { chainPrizeSummary } from "../../chain-prizes";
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
  expanded: boolean;
  lastFinishedChainRound?: ChainRoundEvent | null;
  /** Open the winning card(s) of a decided chain round. */
  onViewRound?: (roundIndex: number) => void;
}

/**
 * Live Play top section (mirrors mobile `CollapsibleLiveTopSection`):
 * - The `NOW PLAYING · rule | PRIZE | REG` bar is always visible so players know the pattern
 * - The `CalledBallStrip` info button (`expanded`) opens the chain round plan
 * - Decided chain rounds can be tapped to view their winning card(s)
 */
export function CollapsibleLiveTopSection({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
  expanded,
  lastFinishedChainRound,
  onViewRound,
}: CollapsibleLiveTopSectionProps) {
  const locale = useLocale();
  const t = useTranslations("arena");
  const [chainExpanded, setChainExpanded] = useState(false);
  const [roundsSheetOpen, setRoundsSheetOpen] = useState(false);

  const isChain = Boolean(session.isChainGame);
  const { data: fetchedRounds = [] } = useChainRoundsQuery(session.id, isChain);

  const roundCount = Math.max(1, session.roundCount ?? 1);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const roundResults = fetchedRounds.length > 0 ? fetchedRounds : (session.roundResults ?? []);
  const prizes = isChain ? chainPrizeSummary(session, fetchedRounds) : null;

  return (
    <div className="space-y-1.5">
      <GameCompactInfoBar
        session={session}
        ruleKey={ruleKey}
        ruleName={ruleName}
        myRegisteredCount={myRegisteredCount}
        variant="livePlay"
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
                  const entry = roundResults.find((r) => r.roundIndex === rNum);
                  const decided = entry != null && entry.isDecided !== false;
                  const current = rNum === currentRound && !decided;
                  const done = decided || rNum < currentRound;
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

              {roundResults
                .filter((r) => r.isDecided !== false)
                .map((res) => {
                  const hasWinners = Boolean(res.winners && res.winners.length > 0);
                  return (
                  <div key={res.roundIndex} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="flex min-w-0 items-center gap-1 truncate text-muted-foreground">
                      <Award className="h-3 w-3 text-amber-500" />
                      R{res.roundIndex} ·{" "}
                      {getLocalizedRuleName(
                        res.gameRule?.key ?? res.gameRuleKey,
                        locale,
                        res.gameRule?.name ?? res.gameRuleName,
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-black text-foreground tabular-nums">
                      {hasWinners ? res.winners!.map((w) => `#${w.cartelaNumber}`).join(", ") : t("noWinnerTitle")}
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
              ? (roundIndex) => {
                  setRoundsSheetOpen(false);
                  onViewRound(roundIndex);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

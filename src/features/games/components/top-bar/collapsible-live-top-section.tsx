"use client";

import { useState } from "react";
import { Award, CheckCircle2, ChevronDown, ChevronUp, Layers } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import { useChainRoundsQuery } from "../../games.queries";
import type { GameSession } from "../../games.types";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";
import { GameCompactInfoBar } from "./game-compact-info-bar";

interface CollapsibleLiveTopSectionProps {
  session: GameSession;
  ruleKey: string;
  ruleName: string;
  myRegisteredCount: number;
  expanded: boolean;
  lastFinishedChainRound?: ChainRoundEvent | null;
}

/**
 * Live Play collapsible top section (mirrors mobile `CollapsibleLiveTopSection`):
 * - Collapsed by default during live play (`expanded = false`) to maximize 2-column board area
 * - Toggled from `CalledBallStrip` info button
 * - Renders inline expandable Chain Game round strip without any modal dialog
 */
export function CollapsibleLiveTopSection({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
  expanded,
  lastFinishedChainRound,
}: CollapsibleLiveTopSectionProps) {
  const locale = useLocale();
  const t = useTranslations("arena");
  const [chainExpanded, setChainExpanded] = useState(false);

  const isChain = Boolean(session.isChainGame);
  const { data: fetchedRounds = [] } = useChainRoundsQuery(session.id, isChain);

  if (!expanded && !isChain) return null;

  const roundCount = Math.max(1, session.roundCount ?? 1);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const roundResults = fetchedRounds.length > 0 ? fetchedRounds : (session.roundResults ?? []);

  return (
    <div className="space-y-1.5">
      {expanded && (
        <div className="animate-in fade-in-0 slide-in-from-top-1 duration-150">
          <GameCompactInfoBar
            session={session}
            ruleKey={ruleKey}
            ruleName={ruleName}
            myRegisteredCount={myRegisteredCount}
            variant="livePlay"
          />
        </div>
      )}

      {isChain && (
        <div className="rounded-xl border border-purple-500/30 bg-live-cluster px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setChainExpanded((v) => !v);
            }}
            aria-expanded={chainExpanded}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-amber-400" />
              <span className="truncate text-[11px] font-black text-foreground">
                {t("category.CHAIN_GAME")} · {t("roundOf", { index: currentRound, count: roundCount })}
              </span>
              {lastFinishedChainRound && !chainExpanded && lastFinishedChainRound.winners.length > 0 && (
                <span className="truncate text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  · R{lastFinishedChainRound.finishedRoundIndex ?? currentRound - 1}:{" "}
                  {lastFinishedChainRound.winners.map((w) => `#${w.cartelaNumber}`).join(", ")}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 text-[11px] font-black text-amber-600 dark:text-amber-400 tabular-nums">
              <span>{Number(session.roundPrizeAmount ?? session.prizePool ?? 0).toLocaleString()} {CURRENCY}</span>
              {chainExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </div>
          </button>

          {chainExpanded && (
            <div className="mt-2 space-y-1.5 border-t border-border/70 pt-2 animate-in fade-in-0 duration-150">
              <div className="grid grid-cols-5 gap-1">
                {Array.from({ length: roundCount }, (_, idx) => {
                  const rNum = idx + 1;
                  const entry = roundResults.find((r) => r.roundIndex === rNum);
                  const decided = entry != null && entry.isDecided !== false;
                  const current = rNum === currentRound && !decided;
                  const done = decided || rNum < currentRound;
                  const stepPrize = entry?.prizeAmount ?? session.roundPrizes?.[idx];
                  return (
                    <div
                      key={rNum}
                      className={cn(
                        "rounded-lg border px-1.5 py-1 text-center text-[9px] font-black tabular-nums",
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
                    </div>
                  );
                })}
              </div>

              {roundResults
                .filter((r) => r.isDecided !== false)
                .map((res) => (
                  <div key={res.roundIndex} className="flex items-center justify-between text-[10px]">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Award className="h-3 w-3 text-amber-500" />
                      R{res.roundIndex} ·{" "}
                      {getLocalizedRuleName(
                        res.gameRule?.key ?? res.gameRuleKey,
                        locale,
                        res.gameRule?.name ?? res.gameRuleName,
                      )}
                    </span>
                    <span className="font-black text-foreground tabular-nums">
                      {res.winners && res.winners.length > 0
                        ? res.winners.map((w) => `#${w.cartelaNumber}`).join(", ")
                        : res.outcome}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

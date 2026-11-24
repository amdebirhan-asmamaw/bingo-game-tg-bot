"use client";

import React from "react";
import { Award, CheckCircle2, Layers, Radio, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { CURRENCY } from "@/lib/utils/money.util";
import { isTerminalStatus } from "../games.mappers";
import { useChainRoundsQuery, useChainRoundWinnersQuery } from "../games.queries";
import type { GameSession } from "../games.types";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";

interface ChainRoundsDialogProps {
  session: GameSession;
  onClose: () => void;
}

/**
 * Interactive round-by-round breakdown for CHAIN_GAME sessions: shows rule,
 * prize share, outcome, winning ball, and decided winners across every round.
 */
export function ChainRoundsDialog({ session, onClose }: ChainRoundsDialogProps) {
  const locale = useLocale();
  const t = useTranslations("arena");
  const { data: fetchedRounds = [] } = useChainRoundsQuery(session.id, Boolean(session.isChainGame));
  const finished = isTerminalStatus(session.status);
  const { data: allWinners } = useChainRoundWinnersQuery(session.id, Boolean(session.isChainGame && finished));

  const roundCount = Math.max(1, session.roundCount ?? 1);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const roundResults = fetchedRounds.length > 0 ? fetchedRounds : (session.roundResults ?? []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in-0"
      role="dialog"
      aria-modal="true"
      aria-label={t("category.CHAIN_GAME")}
    >
      <div className="relative max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-purple-500/40 bg-card p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-purple-600 dark:text-amber-400" />
            <div>
              <h3 className="text-sm font-black text-foreground">{t("category.CHAIN_GAME")}</h3>
              <p className="text-[11px] text-muted-foreground">
                {t("roundOf", { index: currentRound, count: roundCount })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {Array.from({ length: roundCount }, (_, idx) => {
            const roundNum = idx + 1;
            const res = roundResults.find((r) => r.roundIndex === roundNum);
            const isResDecided = res != null && res.isDecided !== false;
            const fullRound = allWinners?.rounds.find((r) => r.roundIndex === roundNum);
            const isCurrent = roundNum === currentRound && !isResDecided && !finished;
            const isDone = Boolean(isResDecided || fullRound) || (finished && roundNum <= currentRound);
            const ruleLabel = getLocalizedRuleName(
              fullRound?.gameRuleKey ?? res?.gameRule?.key ?? res?.gameRuleKey ?? session.gameRule?.key,
              locale,
              fullRound?.gameRuleName ?? res?.gameRule?.name ?? res?.gameRuleName ?? session.gameRule?.name,
            );
            const prizeValue =
              fullRound?.prizeAmount ??
              (res?.prizeAmount != null ? Number(res.prizeAmount) : undefined) ??
              (session.roundPrizes?.[idx] != null ? Number(session.roundPrizes[idx]) : session.prizePool);

            return (
              <div
                key={roundNum}
                className={cn(
                  "rounded-2xl border p-3 space-y-2",
                  isCurrent
                    ? "border-amber-500 bg-amber-500/10"
                    : isDone
                      ? "border-emerald-500/35 bg-emerald-500/5"
                      : "border-border bg-surface-raised",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isCurrent ? (
                      <Radio className="h-3.5 w-3.5 shrink-0 text-amber-500 animate-pulse" />
                    ) : isDone ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : null}
                    <span className="text-xs font-black text-foreground">
                      R{roundNum} · {ruleLabel}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-black tabular-nums text-amber-600 dark:text-amber-400">
                    {Number(prizeValue ?? 0).toLocaleString()} {CURRENCY}
                  </span>
                </div>

                {res?.winningBallNumber && (
                  <p className="text-[11px] text-muted-foreground">
                    {t("winningBall")}:{" "}
                    <strong className="text-foreground">
                      {res.winningBallLetter ?? ""}-{res.winningBallNumber}
                    </strong>
                  </p>
                )}

                {fullRound && fullRound.winnerResults.length > 0 ? (
                  <div className="space-y-1">
                    {fullRound.winnerResults.map((w) => (
                      <div
                        key={w.gameCartelaId}
                        className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-card px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-bold text-foreground tabular-nums">
                          #{w.cartelaNumber} {w.isMine ? `(${t("yours")})` : w.phoneNumber ? `· ${w.phoneNumber}` : ""}
                        </span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{w.amount.toLocaleString()} {CURRENCY}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : res?.winners && res.winners.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {res.winners.map((w, wIdx) => (
                      <span
                        key={`${w.cartelaNumber}-${wIdx}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-card px-2 py-0.5 text-[10px] font-bold text-foreground tabular-nums"
                      >
                        <Award className="h-3 w-3 text-amber-500" />#{w.cartelaNumber}
                        {w.owner === "ME" ? ` (${t("yours")})` : ""}
                      </span>
                    ))}
                  </div>
                ) : isResDecided && res?.outcome ? (
                  <p className="text-[11px] text-muted-foreground">{res.outcome}</p>
                ) : null}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-2xl bg-purple-800 text-xs font-black text-white dark:bg-amber-500 dark:text-slate-950"
        >
          {t("close")}
        </button>
      </div>
    </div>
  );
}

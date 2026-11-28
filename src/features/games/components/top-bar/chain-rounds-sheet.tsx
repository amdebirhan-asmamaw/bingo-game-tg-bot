"use client";

import { Award, CheckCircle2, Eye, Layers, Lock, Play } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import { chainPrizeSummary } from "../../chain-prizes";
import { useChainRoundsQuery } from "../../games.queries";
import type { GameSession } from "../../games.types";
import { getLocalizedRuleName, getRulePreviewSamples } from "../../patterns/game-rule-catalog";
import { RulePatternPreviewGrid } from "./rule-pattern-popover";

type RoundState = "WON" | "FORFEITED" | "NO_WINNER" | "CURRENT" | "UPCOMING";

interface ChainRoundsSheetProps {
  session: GameSession;
  open: boolean;
  onClose: () => void;
  /** Open the winning card(s) of a decided round. */
  onViewRound?: (roundIndex: number) => void;
}

/**
 * Every round of a chain game at a glance (mobile `showChainGameRoundsDialog`, plus
 * each round's pattern preview and a how-to-play note): rule, prize, state, winners
 * and the total prize of the whole chain.
 */
export function ChainRoundsSheet({ session, open, onClose, onViewRound }: ChainRoundsSheetProps) {
  const t = useTranslations("arena");
  const locale = useLocale();
  const { data: plan = [] } = useChainRoundsQuery(session.id, open);
  const prizes = chainPrizeSummary(session, plan);
  const roundCount = prizes.perRound.length;
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const isRegistration = session.status === "READY" || session.status === "NEXT";

  const rounds = Array.from({ length: roundCount }, (_, idx) => {
    const roundIndex = idx + 1;
    const entry = plan.find((r) => r.roundIndex === roundIndex);
    const ruleKey =
      entry?.gameRule?.key ??
      entry?.gameRuleKey ??
      (roundIndex === currentRound ? (session.gameRule?.key ?? session.ruleType) : null) ??
      null;
    const ruleName = ruleKey
      ? getLocalizedRuleName(ruleKey, locale, entry?.gameRule?.name ?? entry?.gameRuleName)
      : (entry?.gameRuleName ?? null);
    const rawState = String(entry?.state ?? entry?.outcome ?? "").toUpperCase();
    const state: RoundState =
      rawState === "WON" || rawState === "FORFEITED" || rawState === "NO_WINNER"
        ? rawState
        : rawState === "CURRENT" || (!entry && roundIndex === currentRound && !isRegistration)
          ? "CURRENT"
          : roundIndex < currentRound && !isRegistration
            ? "WON"
            : "UPCOMING";
    return {
      roundIndex,
      ruleKey,
      ruleName,
      state,
      prize: prizes.perRound[idx],
      winners: entry?.winners ?? [],
      previewCells: ruleKey ? (getRulePreviewSamples(ruleKey)[0]?.cells ?? []) : [],
    };
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-purple-600 dark:text-amber-400" />
          {t("chainRoundsTitle", { count: roundCount })}
        </span>
      }
      subtitle={t("chainTotalPrize", { amount: `${prizes.total.toLocaleString()} ${CURRENCY}` })}
    >
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{t("totalPrize")}</p>
            <p className="text-sm font-black tabular-nums text-amber-700 dark:text-amber-300">
              {prizes.total.toLocaleString()} {CURRENCY}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-raised px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{t("roundsLabel")}</p>
            <p className="text-sm font-black tabular-nums text-foreground">
              {isRegistration ? roundCount : t("roundOf", { index: currentRound, count: roundCount })}
            </p>
          </div>
        </div>

        <ul className="space-y-1.5">
          {rounds.map((round) => (
            <li
              key={round.roundIndex}
              className={cn(
                "flex gap-2.5 rounded-xl border p-2",
                round.state === "CURRENT"
                  ? "border-amber-500 bg-amber-500/10"
                  : round.state === "WON"
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-border bg-surface-raised",
              )}
            >
              <RulePatternPreviewGrid cells={round.previewCells} className="w-[4.5rem] shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-black text-foreground">R{round.roundIndex}</span>
                  <RoundStateBadge state={round.state} />
                </div>
                <p className="truncate text-[11px] font-bold text-foreground">{round.ruleName ?? "—"}</p>
                <p className="text-[11px] font-black tabular-nums text-amber-700 dark:text-amber-300">
                  {round.prize.toLocaleString()} {CURRENCY}
                </p>
                {round.winners.length > 0 && (
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1 truncate text-[10px] font-bold tabular-nums text-muted-foreground">
                      <Award className="h-3 w-3 shrink-0 text-amber-500" />
                      {round.winners.map((w) => `#${w.cartelaNumber}`).join(", ")}
                    </span>
                    {onViewRound && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.selection();
                          onViewRound(round.roundIndex);
                        }}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-card px-1.5 py-0.5 text-[9px] font-black text-foreground active:scale-95"
                      >
                        <Eye className="h-2.5 w-2.5" />
                        {t("view")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-2.5">
          <p className="mb-1 text-[11px] font-black text-foreground">{t("chainHowToTitle")}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-[10px] font-medium leading-snug text-muted-foreground">
            <li>{t("chainHowToRounds", { count: roundCount })}</li>
            <li>{t("chainHowToBalls")}</li>
            <li>{t("chainHowToNewBall")}</li>
            <li>{t("chainHowToSplit")}</li>
          </ul>
        </div>
      </div>
    </BottomSheet>
  );
}

function RoundStateBadge({ state }: { state: RoundState }) {
  const t = useTranslations("arena");
  const { icon, className } =
    state === "WON"
      ? { icon: <CheckCircle2 className="h-2.5 w-2.5" />, className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" }
      : state === "CURRENT"
        ? { icon: <Play className="h-2.5 w-2.5" />, className: "bg-amber-500/20 text-amber-700 dark:text-amber-300" }
        : state === "UPCOMING"
          ? { icon: <Lock className="h-2.5 w-2.5" />, className: "bg-muted text-muted-foreground" }
          : { icon: null, className: "bg-rose-500/15 text-rose-700 dark:text-rose-300" };
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black", className)}>
      {icon}
      {t(`chainRoundState.${state}`)}
    </span>
  );
}

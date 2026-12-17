"use client";

import { Eye, EyeOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import type { GameSession } from "../../games.types";
import type { LivePresentationPhase } from "../../live-presentation-phase";
import type { CalledBall } from "../../live-state-engine";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";
import { BingoBall } from "../ui/bingo-ball";

interface MissedLiveGamePreviewProps {
  liveGame: GameSession;
  phase: LivePresentationPhase;
  calledBalls: readonly CalledBall[];
  isSpectatingFull: boolean;
  onToggleSpectate: () => void;
}

/**
 * Compact read-only live round preview shown below next-round registration
 * when the player has 0 cartelas in the active live round (mirrors mobile
 * `MissedLiveGamePreview`).
 */
export function MissedLiveGamePreview({
  liveGame,
  phase,
  calledBalls,
  isSpectatingFull,
  onToggleSpectate,
}: MissedLiveGamePreviewProps) {
  const t = useTranslations("arena");
  const locale = useLocale();

  const rule = liveGame.gameRule?.key ?? liveGame.ruleType ?? "ONE_LINE";
  const ruleName = getLocalizedRuleName(rule, locale, liveGame.gameRule?.name);
  const recentBalls = [...calledBalls].reverse();
  const calledTotal = Math.max(calledBalls.length, liveGame.calledNumbersCount ?? 0);
  const remainingCount = Math.max(0, 75 - calledTotal);

  if (isSpectatingFull) {
    return (
      <div
        data-testid="missed-live-game-preview"
        className="flex items-center justify-between gap-2 rounded-2xl border border-live-cluster-border bg-live-cluster px-3 py-2 shadow-xs"
      >
        <p className="min-w-0 truncate text-xs font-black text-foreground dark:text-[#F5C542]">
          {t("missedPreviewGameTitle", { gameName: ruleName })}
        </p>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onToggleSpectate();
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1 text-[10px] font-black text-foreground active:scale-95"
        >
          <EyeOff className="h-3 w-3" />
          <span>{t("registerNext")}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="missed-live-game-preview"
      className="space-y-1.5 rounded-2xl border border-live-cluster-border bg-live-cluster px-2.5 py-2 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-xs font-black text-foreground dark:text-[#F5C542]">
          {t("missedPreviewGameTitle", { gameName: ruleName })}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[11px] font-extrabold text-primary dark:text-[#F5C542]">
            {t(`phase.${phase}`)}
          </span>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onToggleSpectate();
            }}
            aria-label={t("watchLive")}
            title={t("watchLive")}
            className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-card px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground active:scale-95"
          >
            <Eye className="h-3 w-3" />
            <span>{t("watchLive")}</span>
          </button>
        </div>
      </div>

      <div className="rounded-full border border-live-card-border/80 bg-live-card/90 px-1.5 py-1">
        {recentBalls.length > 0 ? (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x pr-3 [mask-image:linear-gradient(to_right,black_90%,transparent)]">
            {recentBalls.map((b, idx) => (
              <BingoBall
                key={b.order}
                letter={b.letter}
                number={b.number}
                size={idx === 0 ? "md" : "sm"}
                highlight={idx === 0}
                className={idx === 0 ? "h-10 w-10 ring-2" : "h-7 w-7 text-[10px]"}
              />
            ))}
          </div>
        ) : (
          <p className="py-1 text-center text-[10px] font-bold text-muted-foreground">{t("waiting")}</p>
        )}
      </div>

      <p className="text-center text-[10px] font-bold tabular-nums text-muted-foreground">
        {t("missedPreviewRemaining", { count: remainingCount })}
      </p>
    </div>
  );
}

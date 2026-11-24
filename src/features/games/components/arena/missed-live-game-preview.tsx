"use client";

import { Eye, EyeOff, Radio, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import type { GameSession } from "../../games.types";
import type { CalledBall } from "../../live-state-engine";
import type { LivePresentationPhase } from "../../live-presentation-phase";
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
 * Compact live round monitor shown above the next round's registration panel
 * whenever a game is in progress without any cartelas registered by this player.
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
  const recentBalls = calledBalls.slice(-5);
  const rule = liveGame.gameRule?.key ?? liveGame.ruleType ?? "ONE_LINE";

  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
            <Radio className="h-4 w-4 animate-pulse" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-black text-foreground">
              {t("gameCode", { code: String(liveGame.playCode ?? liveGame.gameNumber ?? "") })} ·{" "}
              {getLocalizedRuleName(rule, locale, liveGame.gameRule?.name)}
            </p>
            <p className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground tabular-nums">
              <Trophy className="h-3 w-3 text-amber-500" />
              {liveGame.prizePool.toLocaleString()} {CURRENCY} · {t(`phase.${phase}`)} (
              {calledBalls.length}/75)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onToggleSpectate();
          }}
          className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-surface-raised px-2.5 py-1.5 text-[11px] font-black text-foreground"
        >
          {isSpectatingFull ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              <span>Register Next</span>
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" />
              <span>Watch Live</span>
            </>
          )}
        </button>
      </div>

      {!isSpectatingFull && recentBalls.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="mr-1 text-[10px] font-bold uppercase text-muted-foreground">
            Recent:
          </span>
          {recentBalls.map((b, idx) => (
            <BingoBall
              key={b.order}
              letter={b.letter}
              number={b.number}
              size={idx === recentBalls.length - 1 ? "md" : "sm"}
            />
          ))}
        </div>
      )}
    </div>
  );
}

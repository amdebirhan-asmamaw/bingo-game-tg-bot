"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Radio, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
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
 * Compact collapsible live round bar shown above Next-Round Registration
 * when the player has 0 cartelas in the active round (mirrors mobile `_MissedRoundFlowCard`).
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
  const [expanded, setExpanded] = useState(false);

  const recentBalls = [...calledBalls].reverse();
  const rule = liveGame.gameRule?.key ?? liveGame.ruleType ?? "ONE_LINE";

  return (
    <div className="rounded-2xl border border-live-cluster-border bg-live-cluster px-2.5 py-2 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setExpanded((v) => !v);
          }}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-black text-foreground">
              {t("gameCode", { code: String(liveGame.playCode ?? liveGame.gameNumber ?? "") })} ·{" "}
              {getLocalizedRuleName(rule, locale, liveGame.gameRule?.name)}
            </p>
            <p className="flex items-center gap-1 text-[10px] font-bold tabular-nums text-muted-foreground">
              <Trophy className="h-3 w-3 text-amber-500" />
              {liveGame.prizePool.toLocaleString()} {CURRENCY} · {t(`phase.${phase}`)} ({calledBalls.length}/75)
            </p>
          </div>
          {!isSpectatingFull && (
            expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onToggleSpectate();
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1 text-[10px] font-black text-foreground active:scale-95"
        >
          {isSpectatingFull ? (
            <>
              <EyeOff className="h-3 w-3" />
              <span>Register Next</span>
            </>
          ) : (
            <>
              <Eye className="h-3 w-3" />
              <span>Watch</span>
            </>
          )}
        </button>
      </div>

      {!isSpectatingFull && expanded && recentBalls.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5 border-t border-border/60 pt-1.5">
          <span className="shrink-0 text-[10px] font-bold text-muted-foreground">Recent:</span>
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain touch-pan-x pr-4 [mask-image:linear-gradient(to_right,black_88%,transparent)]">
            {recentBalls.map((b, idx) => (
              <BingoBall
                key={b.order}
                letter={b.letter}
                number={b.number}
                size="sm"
                highlight={idx === 0}
                className="h-7 w-7"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

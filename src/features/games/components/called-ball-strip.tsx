"use client";

import { memo } from "react";
import { LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSecondsUntil } from "../hooks/use-server-now";
import type { CalledBall } from "../live-state-engine";
import { BingoBall } from "./ui/bingo-ball";

interface CalledBallStripProps {
  balls: CalledBall[];
  /** Next auto-call deadline; hidden while a claim pauses calling. */
  nextAutoCallAt?: string | null;
  isPaused?: boolean;
  onOpenBoard?: () => void;
}

const RECENT_COUNT = 8;

function NextBallCountdown({ at }: { at: string }) {
  const t = useTranslations("arena");
  const seconds = useSecondsUntil(at);
  return (
    <span className="tabular-nums" aria-live="off">
      {t("nextBallIn", { seconds })}
    </span>
  );
}

/** Latest ball + recent balls + next-ball countdown (mobile `CalledNumbersStrip`). */
export const CalledBallStrip = memo(function CalledBallStrip({
  balls,
  nextAutoCallAt,
  isPaused = false,
  onOpenBoard,
}: CalledBallStripProps) {
  const t = useTranslations("arena");
  const latest = balls[balls.length - 1];
  const recent = balls.slice(-RECENT_COUNT - 1, -1).reverse();

  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
      <div className="flex w-16 flex-col items-center gap-1">
        {latest ? (
          <BingoBall key={latest.order} number={latest.number} letter={latest.letter} size="lg" highlight className="animate-in zoom-in-50 duration-300" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-border text-[10px] font-bold text-muted-foreground">
            {t("waiting")}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
          <span className="tabular-nums">{t("drawnCount", { count: balls.length })}</span>
          {isPaused ? (
            <span className="font-bold text-amber-600 dark:text-amber-400">{t("callingPaused")}</span>
          ) : nextAutoCallAt ? (
            <NextBallCountdown at={nextAutoCallAt} />
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_80%,transparent)]">
          {recent.length === 0 ? (
            <span className="text-xs italic text-muted-foreground">{t("noPreviousBalls")}</span>
          ) : (
            recent.map((b) => <BingoBall key={b.order} number={b.number} letter={b.letter} size="sm" />)
          )}
        </div>
      </div>

      {onOpenBoard && (
        <button
          type="button"
          onClick={onOpenBoard}
          aria-label={t("openBoard")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-raised text-foreground active:scale-95"
        >
          <LayoutGrid className="h-4 w-4" />
        </button>
      )}
    </div>
  );
});

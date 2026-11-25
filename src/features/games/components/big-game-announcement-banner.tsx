"use client";

import React from "react";
import { Play, Sparkles, Ticket, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { useBigGameCurrentQuery, useCurrentOperations, useDisplayConfig } from "../games.queries";
import { useSecondsUntil } from "../hooks/use-server-now";

/**
 * Promo/entry banner for an active or scheduled Big Game, gated by backend
 * `GET /games/display-config` (`bigGamePromotionCardEnabled`) just like mobile.
 */
export function BigGameAnnouncementBanner() {
  const t = useTranslations("arena");
  const { data: displayConfig } = useDisplayConfig();
  const { data: bigGame } = useBigGameCurrentQuery();
  const { data: operations } = useCurrentOperations();

  const publicBigGameSession =
    operations?.liveGame?.isBigGame
      ? operations.liveGame
      : operations?.registrationOpenGame?.isBigGame
        ? operations.registrationOpenGame
        : null;
  const publicBigGameQueue = operations?.queue.find((q) => q.category === "BIG_GAME") ?? null;

  const targetTime =
    bigGame?.session.status === "READY"
      ? (bigGame.session.scheduledStartAt ?? bigGame.session.nextRoundStartsAt)
      : bigGame?.nextRoundRegistration?.scheduledStartAt ??
        publicBigGameSession?.scheduledStartAt ??
        publicBigGameQueue?.scheduledStartAt;
  const countdownSec = useSecondsUntil(targetTime);

  if (!displayConfig?.bigGameAnnouncementEnabled) {
    return null;
  }

  if (!bigGame && !publicBigGameSession && !publicBigGameQueue) {
    return null;
  }

  const session = bigGame?.session ?? publicBigGameSession;
  const title = bigGame?.bigGameName || publicBigGameQueue?.name || t("category.BIG_GAME");
  const bigGameTicketBalance = bigGame?.bigGameTicketBalance ?? 0;
  const isLive =
    session != null &&
    (session.status === "PLAYING" ||
      session.status === "CHECKING" ||
      session.status === "WINNER_WINDOW");
  const prize = session?.fixedPrizeAmount ?? session?.prizePool ?? publicBigGameQueue?.entryFee ?? 0;

  return (
    <Link
      href="/play/big-game"
      onClick={() => haptics.selection()}
      className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-purple-500/10 px-3.5 py-2.5 shadow-sm transition hover:border-amber-500/70 active:scale-[0.99]"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-sm">
          {isLive ? <Play className="h-4 w-4 fill-current" /> : <Sparkles className="h-4 w-4" />}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-black text-foreground">
              {title}
            </span>
            {isLive && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                LIVE
              </span>
            )}
          </div>
          <p className="truncate text-[11px] font-semibold text-muted-foreground tabular-nums">
            {Number(prize).toLocaleString()} {CURRENCY}
            {bigGameTicketBalance > 0 ? ` · ${bigGameTicketBalance} 🎟` : ""}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {countdownSec > 0 && !isLive && (
          <span className="flex items-center gap-1 rounded-xl border border-amber-500/35 bg-card px-2 py-1 text-[10px] font-black tabular-nums text-amber-700 dark:text-amber-300">
            <Timer className="h-3 w-3" />
            {Math.floor(countdownSec / 60)}:{String(countdownSec % 60).padStart(2, "0")}
          </span>
        )}
        <span className="flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-[10px] font-black text-slate-950">
          <Ticket className="h-3 w-3" />
          {isLive ? t("phase.liveCalling") : t("openBigGame")}
        </span>
      </div>
    </Link>
  );
}

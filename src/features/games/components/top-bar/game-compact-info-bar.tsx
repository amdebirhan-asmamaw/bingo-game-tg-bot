"use client";

import { Gift, Layers, Sparkles, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { CURRENCY } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import type { GameSession } from "../../games.types";
import { RulePatternPopover } from "./rule-pattern-popover";

interface GameCompactInfoBarProps {
  session: GameSession;
  ruleKey: string;
  ruleName: string;
  myRegisteredCount: number;
  variant: "registrationOpen" | "livePlay";
  className?: string;
}

/**
 * Compact horizontal stat strip matching mobile `GameCompactInfoBar`:
 * - `registrationOpen`: 4 columns (`GAME | ENTRY | PRIZE | REG`)
 * - `livePlay`: 3 columns (`NOW PLAYING | PRIZE | REG`)
 */
export function GameCompactInfoBar({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
  variant,
  className,
}: GameCompactInfoBarProps) {
  const t = useTranslations("arena");
  const isBonus = Boolean(session.isBonus || session.category === "BONUS");
  const isBigGotd = session.category === "BIG_GOTD";
  const isBigGame = Boolean(session.isBigGame || session.category === "BIG_GAME");
  const isChain = Boolean(session.isChainGame || session.category === "CHAIN_GAME");

  const roundIdx = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const chainRoundPrize = isChain || isBigGame ? session.roundPrizes?.[roundIdx - 1] : undefined;
  const prizeDisplay = Number(
    session.roundPrizeAmount ?? chainRoundPrize ?? session.fixedPrizeAmount ?? session.prizePool ?? 0,
  );
  // Mobile `registrationRegDisplayCount`: chain/big/bonus show the player's own cards.
  const liveRegCount =
    isChain || isBigGame || isBonus
      ? myRegisteredCount
      : (session.registeredCartelasCount ?? session.registeredCount ?? myRegisteredCount);
  const code = String(session.playCode ?? session.gameNumber ?? "");

  return (
    <div className={cn("space-y-1.5", className)}>
      {variant === "registrationOpen" ? (
        <div className="grid grid-cols-4 divide-x divide-border/70 rounded-xl border border-border/80 bg-card/90 py-1.5 text-center">
          <div className="min-w-0 px-1.5 text-left">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("gameRule")}
            </p>
            <div className="flex items-center gap-0.5">
              <span className="truncate text-[11px] font-black text-foreground">{ruleName}</span>
              <RulePatternPopover ruleKey={ruleKey} ruleName={ruleName} />
            </div>
          </div>

          <div className="min-w-0 px-1.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("entryFee")}
            </p>
            <p className="truncate text-[11px] font-black tabular-nums text-foreground">
              {isBonus ? t("free") : `${session.entryFee.toLocaleString()} ${CURRENCY}`}
            </p>
          </div>

          <div className="min-w-0 px-1.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("prizePool")}
            </p>
            <p className="truncate text-[11px] font-black tabular-nums text-amber-600 dark:text-amber-400">
              {prizeDisplay.toLocaleString()} {CURRENCY}
            </p>
          </div>

          <div className="min-w-0 px-1.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("myRegShort")}
            </p>
            <p className="truncate text-[11px] font-black tabular-nums text-emerald-600 dark:text-emerald-400">
              {myRegisteredCount}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[1.5fr_1fr_auto] divide-x divide-border/70 rounded-xl border border-live-cluster-border bg-live-cluster py-1.5">
          <div className="min-w-0 px-2.5">
            <p className="truncate text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("nowPlaying")} {code ? `· #${code}` : ""}
            </p>
            <div className="flex items-center gap-1">
              <span className="truncate text-xs font-black text-foreground">{ruleName}</span>
              <RulePatternPopover ruleKey={ruleKey} ruleName={ruleName} />
            </div>
          </div>

          <div className="min-w-0 px-2.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("prizePool")}
            </p>
            <p className="truncate text-xs font-black tabular-nums text-amber-600 dark:text-amber-400">
              {prizeDisplay.toLocaleString()} {CURRENCY}
            </p>
          </div>

          <div className="px-3 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("myRegShort")}
            </p>
            <p className="text-xs font-black tabular-nums text-foreground">
              {liveRegCount}
            </p>
          </div>
        </div>
      )}

      {(isBonus || isBigGotd || isBigGame || (isChain && variant === "registrationOpen")) && (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5 text-[10px] font-bold text-muted-foreground">
          {isBonus && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
              <Gift className="h-3 w-3" />
              {t("category.BONUS")} · {t("freeEntry")}
            </span>
          )}
          {isBigGotd && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
              <Sparkles className="h-3 w-3" />
              {t("category.BIG_GOTD")}
            </span>
          )}
          {isBigGame && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
              <Trophy className="h-3 w-3" />
              {t("category.BIG_GAME")}
            </span>
          )}
          {isChain && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-purple-700 dark:text-purple-300">
              <Layers className="h-3 w-3" />
              {t("category.CHAIN_GAME")} · {t("roundOf", { index: session.roundIndex ?? 1, count: session.roundCount ?? 1 })}
            </span>
          )}
          {session.maxCartelasPerPlayer != null && session.maxCartelasPerPlayer > 0 && (
            <span className="tabular-nums">{t("maxPerPlayer", { count: session.maxCartelasPerPlayer })}</span>
          )}
        </div>
      )}
    </div>
  );
}

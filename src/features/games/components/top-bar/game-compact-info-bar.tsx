"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ChevronRight, Gift, Layers, Sparkles, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import type { GameSession } from "../../games.types";
import { resolveRegDisplayCount } from "../../games.mappers";
import { chainPrizeSummary } from "../../chain-prizes";
import { RulePatternPopover } from "./rule-pattern-popover";

// Opened on tap only: keep it (and its pattern previews) out of the live bundle.
const ChainRoundsSheet = dynamic(() => import("./chain-rounds-sheet").then((m) => m.ChainRoundsSheet), {
  ssr: false,
});


interface GameCompactInfoBarProps {
  session: GameSession;
  ruleKey: string;
  ruleName: string;
  myRegisteredCount: number;
  /** Optional registration-state total registered cartelas for `NORMAL` games. */
  totalRegisteredCount?: number | null;
  variant: "registrationOpen" | "livePlay";
  onViewRound?: (roundIndex: number, cartelaNumber?: number) => void;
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
  totalRegisteredCount,
  variant,
  onViewRound,
  className,
}: GameCompactInfoBarProps) {
  const t = useTranslations("arena");
  const isBonus = Boolean(session.isBonus || session.category === "BONUS");
  const isBigGotd = session.category === "BIG_GOTD";
  const isBigGame = Boolean(session.isBigGame || session.category === "BIG_GAME");
  const isChain = Boolean(session.isChainGame || session.category === "CHAIN_GAME");
  const isPersonalRegCount = isBonus || isBigGotd || isBigGame || isChain;

  const roundIdx = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const chainRoundPrize = isChain || isBigGame ? session.roundPrizes?.[roundIdx - 1] : undefined;
  const prizeDisplay = Number(
    chainRoundPrize ?? session.roundPrizeAmount ?? session.fixedPrizeAmount ?? session.prizePool ?? 0,
  );
  // Chain games: registration advertises the whole-chain pool; live play shows the
  // active round's prize with the total underneath (mobile `ChainGameInfoStrip`).
  const chainPrizes = isChain ? chainPrizeSummary(session) : null;
  const [roundsOpen, setRoundsOpen] = useState(false);
  const openRounds = () => {
    haptics.selection();
    setRoundsOpen(true);
  };
  // Mobile `registrationRegDisplayCount`: normal games show total registrations;
  // bonus/big/GOTD/chain show only the player's own cards.
  const regDisplayCount = resolveRegDisplayCount({
    session,
    myRegisteredCount,
    registrationStateCount: totalRegisteredCount,
  });
  const regLabel = isPersonalRegCount ? t("myRegShort") : t("regShort");
  const code = String(session.playCode ?? session.gameNumber ?? "");

  return (
    <div className={cn("space-y-1.5", className)}>
      {variant === "registrationOpen" ? (
        <div className="grid grid-cols-[1.5fr_0.9fr_1.05fr_0.75fr] items-center divide-x divide-border/70 rounded-xl border border-border/80 bg-card/90 py-1">
          <div className="min-w-0 px-1.5 text-left">
            <RulePatternPopover
              ruleKey={ruleKey}
              ruleName={ruleName}
              variant="chip"
              eyebrow={t("gameRule")}
            />
          </div>

          <div className="min-w-0 px-1.5 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {t("entryFee")}
            </p>
            <p className="truncate text-[11px] font-black tabular-nums text-foreground">
              {isBonus ? t("free") : formatEtb(session.entryFee)}
            </p>
          </div>

          <div className="min-w-0 px-1 text-center">
            <div className="mx-auto rounded-lg border border-gold/40 bg-live-cluster/90 px-1.5 py-0.5">
              <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                {chainPrizes ? t("totalPrize") : t("prizePool")}
              </p>
              <p className="truncate text-[11px] font-black tabular-nums text-amber-700 dark:text-[#F5C542]">
                {formatEtb(chainPrizes?.total ?? prizeDisplay)}
              </p>
            </div>
          </div>

          <div className="min-w-0 px-1.5 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {regLabel}
            </p>
            <p
              data-testid="compact-info-reg-count"
              className="truncate text-[11px] font-black tabular-nums text-foreground"
            >
              {regDisplayCount}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[1.6fr_1fr_auto] items-center divide-x divide-border/70 rounded-xl border border-live-cluster-border bg-live-cluster py-1">
          <div className="min-w-0 px-1.5">
            <RulePatternPopover
              ruleKey={ruleKey}
              ruleName={ruleName}
              variant="chip"
              eyebrow={`${t("nowPlaying")}${code ? ` · #${code}` : ""}`}
            />
          </div>

          <div className="min-w-0 px-2.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {chainPrizes ? t("roundPrize") : t("prizePool")}
            </p>
            <p className="truncate text-xs font-black tabular-nums text-amber-600 dark:text-amber-400">
              {formatEtb(chainPrizes?.currentRound ?? prizeDisplay)}
            </p>
            {chainPrizes && (
              <p className="truncate text-[9px] font-bold tabular-nums text-muted-foreground">
                {t("totalShort", { amount: chainPrizes.total.toLocaleString() })}
              </p>
            )}
          </div>

          <div className="px-3 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
              {regLabel}
            </p>
            <p data-testid="compact-info-reg-count" className="text-xs font-black tabular-nums text-foreground">
              {regDisplayCount}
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
            <button
              type="button"
              onClick={openRounds}
              className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-purple-700 active:scale-95 dark:text-purple-300"
            >
              <Layers className="h-3 w-3" />
              {t("category.CHAIN_GAME")} · {t("roundsCount", { count: chainPrizes?.perRound.length ?? session.roundCount ?? 1 })}
              <ChevronRight className="h-3 w-3" />
            </button>
          )}
          {chainPrizes?.perRound.map((prize, idx) => (
            <button
              key={idx}
              type="button"
              onClick={openRounds}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 tabular-nums text-foreground active:scale-95"
            >
              R{idx + 1} · {prize.toLocaleString()}
            </button>
          ))}
          {session.maxCartelasPerPlayer != null && session.maxCartelasPerPlayer > 0 && (
            <span className="tabular-nums">{t("maxPerPlayer", { count: session.maxCartelasPerPlayer })}</span>
          )}
        </div>
      )}

      {isChain && roundsOpen && (
        <ChainRoundsSheet
          session={session}
          open
          onClose={() => setRoundsOpen(false)}
          onViewRound={
            onViewRound
              ? (roundIndex, cartelaNumber) => {
                  setRoundsOpen(false);
                  onViewRound(roundIndex, cartelaNumber);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}

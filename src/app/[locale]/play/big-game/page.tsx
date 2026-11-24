"use client";

import React from "react";
import { Layers, Ticket, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  BigGameCollapsibleBanner,
  BigGameEmptyView,
  BigGameRoundHistory,
  BigGameScheduledView,
  BigGameWaitingView,
  resolveBigGamePhase,
  useBigGameCurrentQuery,
  useBigGameSocketSync,
} from "@/features/games";
import { ArenaRegistrationPanel } from "@/features/games/components/arena/arena-registration-panel";
import { LiveArenaView } from "@/features/games/components/live-arena-view";
import { RegistrationOpenCluster } from "@/features/games/components/top-bar/registration-open-cluster";
import { useRerenderAt, useServerNow } from "@/features/games/hooks/use-server-now";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { useWalletQuery } from "@/features/wallet";
import { CURRENCY } from "@/lib/utils/money.util";

export default function BigGameHubPage() {
  const t = useTranslations("bigGameFlow");
  const locale = useLocale();

  // Instant real-time updates via WebSocket
  useBigGameSocketSync();

  const { data: bigGame, isLoading } = useBigGameCurrentQuery();
  const { data: wallet } = useWalletQuery();

  const session = bigGame?.session ?? null;
  const nextReg = bigGame?.nextRoundRegistration ?? null;

  useRerenderAt([
    session?.registrationOpensAt,
    session?.scheduledStartAt,
    session?.nextRoundStartsAt,
    nextReg?.scheduledStartAt,
  ]);
  const nowMs = useServerNow();

  const tickets = wallet?.bigGameTicketBalance ?? bigGame?.bigGameTicketBalance ?? 0;

  const phase = resolveBigGamePhase(
    session
      ? {
          ...session,
          heldWaitingForLiveSlot: bigGame?.heldWaitingForLiveSlot,
        }
      : null,
    nowMs,
  );

  const rule = session?.gameRule?.key ?? session?.ruleType ?? "ONE_LINE";
  const ruleName = getLocalizedRuleName(rule, locale, session?.gameRule?.name);

  return (
    <div className="space-y-3 pb-6">
      {/* Top Header Strip with Title & Big Game Tickets */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-live-cluster-border bg-live-cluster px-3 py-2 shadow-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-[#F5C542]">
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black text-foreground">
              {bigGame?.bigGameName || t("title")}
            </h1>
            <p className="truncate text-[10px] font-medium text-muted-foreground">
              {t("subtitle")}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-black tabular-nums text-amber-700 dark:text-[#F5C542]">
          <Ticket className="h-3.5 w-3.5" />
          <span>{tickets}</span>
        </div>
      </div>

      {/* Main Body per Phase */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-3xl border border-border bg-card" />
          ))}
        </div>
      ) : !bigGame || !session || phase === "none" || phase === "cancelled" ? (
        <BigGameEmptyView />
      ) : phase === "beforeRegistrationOpens" ? (
        <BigGameScheduledView
          session={session}
          title={bigGame.bigGameName || undefined}
          finishedRounds={bigGame.finishedRounds}
        />
      ) : phase === "waitingToPlay" ? (
        <BigGameWaitingView
          session={session}
          title={bigGame.bigGameName || undefined}
          heldWaitingForLiveSlot={bigGame.heldWaitingForLiveSlot}
          blockingLiveGame={bigGame.blockingLiveGame}
          finishedRounds={bigGame.finishedRounds}
        />
      ) : phase === "registrationOpen" ? (
        <div className="space-y-2.5">
          <BigGameCollapsibleBanner
            session={session}
            title={bigGame.bigGameName || undefined}
            countdownLabel={t("playStartsIn")}
            countdownTarget={session.scheduledStartAt}
            finishedRounds={bigGame.finishedRounds}
            compact={true}
          />
          <RegistrationOpenCluster
            session={session}
            ruleKey={rule}
            ruleName={ruleName}
            myRegisteredCount={0}
          />
          <ArenaRegistrationPanel session={session} wallet={wallet} />
        </div>
      ) : (
        /* live or finishedReview */
        <div className="space-y-3">
          <BigGameCollapsibleBanner
            session={session}
            title={bigGame.bigGameName || undefined}
            finishedRounds={bigGame.finishedRounds}
            compact={true}
          />

          <LiveArenaView sessionIdProp={session.id} sessionOverride={session} />

          {/* Concurrent Next Round Registration while Round N is in Live Play */}
          {nextReg && (
            <section className="space-y-3 rounded-3xl border-2 border-emerald-500/40 bg-card p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
                    {t("registerNextRound", {
                      round: nextReg.roundIndex ?? (session.roundIndex ?? 1) + 1,
                    })}
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-300 tabular-nums">
                  {Number(nextReg.fixedPrizeAmount ?? nextReg.prizePool).toLocaleString()}{" "}
                  {CURRENCY}
                </span>
              </div>
              <ArenaRegistrationPanel session={nextReg} wallet={wallet} />
            </section>
          )}
        </div>
      )}

      {/* Completed Multi-Round History (Bottom) */}
      {bigGame && bigGame.finishedRounds.length > 0 && (
        <BigGameRoundHistory
          slotId={session?.slotId ?? undefined}
          finishedRounds={bigGame.finishedRounds}
        />
      )}
    </div>
  );
}

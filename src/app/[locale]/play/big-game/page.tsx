"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Layers, LogIn, Ticket, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/use-auth";
import { useMyCartelas } from "@/features/cartelas";
import {
  BigGameCollapsibleBanner,
  BigGameEmptyView,
  BigGamePremiumCard,
  BigGameRoundHistory,
  BigGameScheduledView,
  BigGameWaitingView,
  gameKeys,
  resolveBigGamePhase,
  useBigGameCurrentQuery,
  useBigGameSocketSync,
  useCurrentOperations,
} from "@/features/games";
import {
  isBigGameFinalRoundCard,
  isBigGameFinalTerminalCard,
  resolveBigGamePresentationSeed,
  resolveRetainedBigGameCardAfterCurrentNull,
} from "@/features/games/domain/big-game-phase";
import {
  isBigGameSummaryDismissed,
  markBigGameSummaryDismissed,
} from "@/features/games/domain/big-game-summary-ledger";
import type { BigGameCurrentState, OperationsSnapshot } from "@/features/games/games.types";
import { ArenaRegistrationPanel } from "@/features/games/components/arena/arena-registration-panel";
import { LiveArenaView } from "@/features/games/components/live-arena-view";
import { RegistrationOpenCluster } from "@/features/games/components/top-bar/registration-open-cluster";
import { useRerenderAt } from "@/features/games/hooks/use-server-now";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { useWalletQuery } from "@/features/wallet";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";

function getPublicBigGamePreview(operations: OperationsSnapshot | undefined) {
  const candidates = [
    operations?.liveGame,
    operations?.checkingGame,
    operations?.registrationOpenGame,
  ];
  for (const c of candidates) {
    if (c && (c.isBigGame || c.category === "BIG_GAME")) {
      return { name: c.gameRule?.name, entryFee: c.entryFee, scheduledStartAt: c.scheduledStartAt };
    }
  }
  const q = operations?.queue.find((slot) => slot.category === "BIG_GAME");
  return q ? { name: q.name, entryFee: q.entryFee, scheduledStartAt: q.scheduledStartAt } : null;
}

export default function BigGameHubPage() {
  const t = useTranslations("bigGameFlow");
  const arenaT = useTranslations("arena");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading, openAuthModal } = useAuth();
  const userId = user?.id ?? null;

  const { data: rawBigGame, isLoading: bigGameLoading, isFetched } = useBigGameCurrentQuery();
  const { data: operations } = useCurrentOperations();
  const { data: wallet } = useWalletQuery();

  const [dismissVersion, setDismissVersion] = useState(0);
  const [retention, setRetention] = useState<{
    prevAuth: boolean;
    prevRaw: BigGameCurrentState | null | undefined;
    prevFetched: boolean;
    lastNonNull: BigGameCurrentState | null;
    retained: BigGameCurrentState | null;
  }>({
    prevAuth: isAuthenticated,
    prevRaw: rawBigGame,
    prevFetched: isFetched,
    lastNonNull: rawBigGame ?? null,
    retained: null,
  });

  // React documented state-during-render adjustment for final-round null teardown retention.
  if (
    retention.prevAuth !== isAuthenticated ||
    retention.prevRaw !== rawBigGame ||
    retention.prevFetched !== isFetched
  ) {
    if (!isAuthenticated) {
      setRetention({
        prevAuth: isAuthenticated,
        prevRaw: rawBigGame,
        prevFetched: isFetched,
        lastNonNull: null,
        retained: null,
      });
    } else if (rawBigGame) {
      const incomingSlot = rawBigGame.session.slotId ?? "";
      const retainedSlot = retention.retained?.session.slotId ?? "";
      let nextRetained = retention.retained;
      if (nextRetained && incomingSlot !== retainedSlot) {
        nextRetained = null;
      } else if (
        isBigGameFinalTerminalCard(rawBigGame.session) ||
        isBigGameFinalRoundCard(rawBigGame.session)
      ) {
        nextRetained = rawBigGame;
      } else if (nextRetained && rawBigGame.session.id !== nextRetained.session.id) {
        nextRetained = null;
      }
      setRetention({
        prevAuth: isAuthenticated,
        prevRaw: rawBigGame,
        prevFetched: isFetched,
        lastNonNull: rawBigGame,
        retained: nextRetained,
      });
    } else if (isFetched && !rawBigGame) {
      const retained = resolveRetainedBigGameCardAfterCurrentNull({
        previousState: retention.lastNonNull,
        alreadyRetained: retention.retained,
        isDismissed: ({ slotId, sessionId }) =>
          isBigGameSummaryDismissed({ userId, slotId, sessionId }),
      });
      setRetention({
        prevAuth: isAuthenticated,
        prevRaw: rawBigGame,
        prevFetched: isFetched,
        lastNonNull: retention.lastNonNull,
        retained,
      });
    } else {
      setRetention({
        ...retention,
        prevAuth: isAuthenticated,
        prevRaw: rawBigGame,
        prevFetched: isFetched,
      });
    }
  }

  const retainedFinalState = retention.retained;
  const effectiveSource = rawBigGame ?? retainedFinalState;
  const bigGame = useMemo(() => {
    void dismissVersion;
    if (!effectiveSource) return null;
    const prevSlotId = effectiveSource.session.slotId ?? effectiveSource.session.gameSlotId ?? "";
    const prevSessionId = effectiveSource.previousRound?.sessionId ?? "";
    const dismissedPrev = isBigGameSummaryDismissed({
      userId,
      slotId: prevSlotId,
      sessionId: prevSessionId,
    });
    const seeded = resolveBigGamePresentationSeed(effectiveSource, {
      isPreviousSummaryDismissed: dismissedPrev,
    });
    if (!seeded) return null;

    // Also suppress an already-dismissed final retained summary.
    if (
      (seeded.session.status === "FINISHED" || seeded.session.status === "NO_WINNER") &&
      isBigGameSummaryDismissed({
        userId,
        slotId: seeded.session.slotId ?? seeded.session.gameSlotId ?? "",
        sessionId: seeded.session.id,
      }) &&
      seeded.nextRoundRegistration
    ) {
      return {
        ...seeded,
        session: seeded.nextRoundRegistration,
        nextRoundRegistration: null,
      };
    }
    return seeded;
  }, [effectiveSource, userId, dismissVersion]);

  const trackedIds = useMemo(() => {
    const sessionIds: string[] = [];
    const slotIds: string[] = [];
    if (rawBigGame?.session.id) sessionIds.push(rawBigGame.session.id);
    if (rawBigGame?.nextRoundRegistration?.id) sessionIds.push(rawBigGame.nextRoundRegistration.id);
    if (retainedFinalState?.session.id) sessionIds.push(retainedFinalState.session.id);
    const sId = effectiveSource?.session.slotId ?? effectiveSource?.session.gameSlotId;
    if (sId) slotIds.push(sId);
    return { sessionIds, slotIds };
  }, [rawBigGame, retainedFinalState, effectiveSource]);

  useBigGameSocketSync(trackedIds);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        // Only what is actually stale: invalidating forced a refetch on every return.
        void queryClient.refetchQueries({ queryKey: gameKeys.bigGame(), stale: true, type: "active" });
        void queryClient.refetchQueries({ queryKey: gameKeys.operations(), stale: true, type: "active" });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [queryClient]);

  const session = bigGame?.session ?? null;
  const nextReg = bigGame?.nextRoundRegistration ?? null;

  const { data: mySessionCartelas = [] } = useMyCartelas(session?.id);
  const myRegisteredCount = useMemo(
    () =>
      session
        ? mySessionCartelas.filter((c) => c.sessionId === session.id && c.status !== "CANCELLED")
            .length
        : 0,
    [mySessionCartelas, session],
  );

  const { data: myNextRegCartelas = [] } = useMyCartelas(nextReg?.id);
  const nextRegCount = useMemo(
    () =>
      nextReg
        ? myNextRegCartelas.filter((c) => c.sessionId === nextReg.id && c.status !== "CANCELLED")
            .length
        : 0,
    [myNextRegCartelas, nextReg],
  );

  // Phase changes only at these deadlines: re-render then, not every second (a 1s
  // page-level tick used to re-render the whole arena / registration grid).
  const nowMs = useRerenderAt([
    session?.registrationOpensAt,
    session?.scheduledStartAt,
    session?.nextRoundStartsAt,
    nextReg?.scheduledStartAt,
  ]);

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

  const publicBigGamePreview = getPublicBigGamePreview(operations);

  const handleDismissSummary = () => {
    if (!session) return;
    haptics.selection();
    const slotId = session.slotId ?? session.gameSlotId ?? "";
    markBigGameSummaryDismissed({ userId, slotId, sessionId: session.id });
    if (!rawBigGame && retainedFinalState) {
      setRetention((curr) => ({ ...curr, retained: null }));
    }
    setDismissVersion((v) => v + 1);
  };

  const isLoading = authLoading || (isAuthenticated && bigGameLoading && !bigGame);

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
              {bigGame?.bigGameName || publicBigGamePreview?.name || t("title")}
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
      ) : !isAuthenticated ? (
        <BigGamePremiumCard className="py-7 px-5 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-[#F5C542]">
            <Trophy className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-black text-foreground">
              {publicBigGamePreview?.name || t("title")}
            </h2>
            <p className="mx-auto max-w-xs text-xs text-muted-foreground">
              Sign in with your account to view your Big Game tickets, upcoming rounds, and book cartelas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("login");
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#F5C542] px-5 py-2.5 text-xs font-black text-[#2B0A57] shadow-md active:scale-95"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </button>
        </BigGamePremiumCard>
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
            myRegisteredCount={myRegisteredCount}
          />
          <ArenaRegistrationPanel session={session} wallet={wallet} />
        </div>
      ) : (
        /* live or finishedReview */
        <div className="space-y-3">
          {phase !== "finishedReview" && (
            <BigGameCollapsibleBanner
              session={session}
              title={bigGame.bigGameName || undefined}
              finishedRounds={bigGame.finishedRounds}
              compact={true}
            />
          )}

          {phase === "finishedReview" && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleDismissSummary}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-black text-amber-700 dark:text-[#F5C542] active:scale-95"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{arenaT("continue")}</span>
              </button>
            </div>
          )}

          <LiveArenaView sessionIdProp={session.id} sessionOverride={session} />

          {/* Concurrent Next Round Registration while Round N is in Live Play or Pinned Review */}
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
                <div className="flex items-center gap-1.5">
                  {nextRegCount > 0 && (
                    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white tabular-nums">
                      {nextRegCount} {arenaT("myRegShort")}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-300 tabular-nums">
                    {formatEtb(nextReg.fixedPrizeAmount ?? nextReg.prizePool)}
                  </span>
                </div>
              </div>
              <ArenaRegistrationPanel session={nextReg} wallet={wallet} />
            </section>
          )}
        </div>
      )}

      {/* Completed Multi-Round History (Bottom) */}
      {isAuthenticated && bigGame && bigGame.finishedRounds.length > 0 && (
        <BigGameRoundHistory
          slotId={session?.slotId ?? undefined}
          finishedRounds={bigGame.finishedRounds}
        />
      )}
    </div>
  );
}

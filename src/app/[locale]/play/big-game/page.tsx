"use client";

import React, { useEffect, useRef, useState } from "react";
import { Award, Clock, Sparkles, Ticket, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/use-auth";
import {
  bigGameSummaryLedger,
  LiveArenaView,
  resolveBigGamePhase,
  useBigGameCurrentQuery,
  useBigGameRoundWinnersQuery,
} from "@/features/games";
import { ArenaRegistrationPanel } from "@/features/games/components/arena/arena-registration-panel";
import { CountdownTargetTracker, serverClock } from "@/features/games/live-state-engine";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { useWalletQuery } from "@/features/wallet";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { ErrorState } from "@/components/shared/error-state";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function BigGameHubPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const bigGameQuery = useBigGameCurrentQuery(isAuthenticated);
  const { data: wallet } = useWalletQuery();

  const snapshot = bigGameQuery.data ?? null;
  const slotId = snapshot?.slot.id;
  const roundWinnersQuery = useBigGameRoundWinnersQuery(slotId, Boolean(slotId && isAuthenticated));

  const [dismissedRoundId, setDismissedRoundId] = useState<string | null>(null);
  const trackerRef = useRef(new CountdownTargetTracker());
  const [countdownSec, setCountdownSec] = useState(0);

  useEffect(() => {
    setDismissedRoundId(bigGameSummaryLedger.getDismissedSessionId(user?.id));
  }, [user?.id]);

  const phase = resolveBigGamePhase(snapshot, dismissedRoundId);

  const countdownTarget =
    phase === "beforeRegistrationOpens"
      ? snapshot?.session.registrationOpensAt || snapshot?.slot.registrationOpensAt
      : phase === "registrationOpen"
        ? snapshot?.session.scheduledStartAt || snapshot?.slot.scheduledStartAt
        : null;

  useEffect(() => {
    if (!countdownTarget) {
      setCountdownSec(0);
      return;
    }
    const tick = () => {
      setCountdownSec(trackerRef.current.readSeconds(countdownTarget, serverClock.getSyncedNow()));
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [countdownTarget]);

  const ticketBalance = snapshot?.bigGameTicketBalance ?? wallet?.bigGameTicketBalance ?? 0;
  const prizeAmount =
    snapshot?.session.fixedPrizeAmount ??
    snapshot?.session.prizePool ??
    snapshot?.slot.fixedPrizeAmount ??
    0;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("bigGame")}
        subtitle={snapshot?.slot.name || t("bigGameSubtitle")}
        fallbackHref="/play"
        rightSlot={
          <div className="flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-black text-amber-600 dark:text-amber-300 tabular-nums">
            <Ticket className="h-3.5 w-3.5" />
            <span>{ticketBalance}</span>
          </div>
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-7 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-500">
            <Trophy className="h-7 w-7" />
          </div>
          <h2 className="text-base font-black text-foreground">{t("bigGame")}</h2>
          <p className="text-xs text-muted-foreground">{t("signInForBigGame")}</p>
          <button
            type="button"
            onClick={() => openAuthModal("guest_prompt")}
            className="rounded-xl bg-amber-500 px-6 py-2.5 text-xs font-black text-slate-950"
          >
            {t("signIn")}
          </button>
        </div>
      ) : bigGameQuery.isLoading ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-3xl border border-border bg-card" />
          <div className="h-44 animate-pulse rounded-3xl border border-border bg-card" />
        </div>
      ) : bigGameQuery.isError ? (
        <ErrorState
          title={t("failedToLoad")}
          action={
            <button
              type="button"
              onClick={() => void bigGameQuery.refetch()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              {t("retry")}
            </button>
          }
        />
      ) : phase === "none" || !snapshot ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
            <Award className="h-7 w-7" />
          </div>
          <h2 className="text-base font-black text-foreground">{t("noScheduledBigGame")}</h2>
          <p className="text-xs text-muted-foreground">{t("noScheduledBigGameDesc")}</p>
          <Link
            href="/play"
            className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            {t("backToLiveArena")}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Big Game Hero Banner */}
          <div className="rounded-3xl border-2 border-amber-500/50 bg-gradient-to-br from-purple-950/30 via-card to-amber-500/10 p-4 shadow-md space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <h2 className="truncate text-sm font-black text-foreground">
                    {snapshot.slot.name || t("bigGame")}
                  </h2>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {getLocalizedRuleName(
                    snapshot.session.gameRule?.key || snapshot.slot.gameRule?.key,
                    locale,
                    snapshot.session.gameRule?.name || snapshot.slot.gameRule?.name,
                  )}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-600 dark:text-amber-300">
                {phase}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-surface-raised p-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-muted-foreground">
                  {t("jackpotPrize")}
                </span>
                <p className="text-sm font-black text-amber-500 tabular-nums">
                  {formatMoney(prizeAmount)} {CURRENCY}
                </p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-muted-foreground">
                  {t("entryFee")}
                </span>
                <p className="text-sm font-black text-foreground tabular-nums">
                  {formatMoney(snapshot.session.entryFee)} {CURRENCY}
                </p>
              </div>
            </div>

            {countdownTarget && countdownSec > 0 && (
              <div className="flex items-center justify-between rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-black text-amber-700 dark:text-amber-300">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  <span>
                    {phase === "beforeRegistrationOpens"
                      ? "Registration opens in"
                      : "Starts in"}
                  </span>
                </span>
                <span className="tabular-nums">{formatCountdown(countdownSec)}</span>
              </div>
            )}
          </div>

          {/* Phase-Specific View */}
          {phase === "beforeRegistrationOpens" && (
            <div className="rounded-3xl border border-border bg-card p-5 text-center space-y-2">
              <p className="text-sm font-black text-foreground">Big Game Scheduled</p>
              <p className="text-xs text-muted-foreground">
                Registration opens automatically when the countdown finishes. Make sure your Big Game tickets or cash balance are ready!
              </p>
            </div>
          )}

          {phase === "waitingToPlay" && (
            <div className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-5 text-center space-y-2">
              <p className="text-sm font-black text-amber-700 dark:text-amber-300">
                {snapshot.heldWaitingForLiveSlot
                  ? "Waiting for Current Regular Game to Finish"
                  : "Preparing Big Game Draw..."}
              </p>
              {snapshot.blockingLiveGame && (
                <p className="text-xs text-muted-foreground">
                  Regular round #{snapshot.blockingLiveGame.gameNumber} is finishing first. Your Big Game starts right after.
                </p>
              )}
            </div>
          )}

          {phase === "cancelled" && (
            <div className="rounded-3xl border border-border bg-card p-5 text-center space-y-1.5">
              <p className="text-sm font-black text-foreground">Big Game Round Cancelled</p>
              <p className="text-xs text-muted-foreground">
                Any entry fees or tickets have been returned to your wallet.
              </p>
            </div>
          )}

          {phase === "finishedReview" && snapshot.previousRound && (
            <div className="rounded-3xl border border-amber-500/40 bg-card p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-500">
                  🏆 Previous Big Game Winners
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    bigGameSummaryLedger.dismiss(user?.id, snapshot.previousRound!.sessionId);
                    setDismissedRoundId(snapshot.previousRound!.sessionId);
                  }}
                  className="rounded-xl bg-amber-500 px-3 py-1 text-[10px] font-black text-slate-950"
                >
                  Continue to Next Round
                </button>
              </div>
              <div className="space-y-1.5">
                {snapshot.previousRound.winnerResults.map((w) => (
                  <div
                    key={w.gameCartelaId}
                    className="flex items-center justify-between rounded-xl border border-border bg-surface-raised px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-foreground">
                      Card #{w.cartelaNumber} {w.isMine ? "(You)" : ""}
                    </span>
                    <span className="font-black text-emerald-500 tabular-nums">
                      +{formatMoney(w.amount)} {CURRENCY}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {phase === "registrationOpen" && (
            <ArenaRegistrationPanel
              sessionId={snapshot.session.id}
              slotId={snapshot.slot.id}
              session={snapshot.session}
              wallet={wallet}
            />
          )}

          {phase === "live" && (
            <div className="space-y-4">
              <LiveArenaView
                sessionIdProp={snapshot.session.id}
                hideBigGameBanner
              />

              {snapshot.nextRoundRegistration && (
                <div className="rounded-3xl border border-amber-500/40 bg-card p-4 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-500">
                    Next Big Game Round Open
                  </h3>
                  <ArenaRegistrationPanel
                    sessionId={snapshot.nextRoundRegistration.id}
                    slotId={snapshot.slot.id}
                    session={snapshot.nextRoundRegistration}
                    wallet={wallet}
                  />
                </div>
              )}
            </div>
          )}

          {/* Multi-Round Winners History */}
          {(roundWinnersQuery.data?.length ?? snapshot.finishedRounds.length) > 0 && (
            <div className="rounded-3xl border border-border bg-card p-4 space-y-2.5 shadow-sm">
              <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                Big Game Round Winners
              </h3>
              <div className="space-y-2">
                {(roundWinnersQuery.data && roundWinnersQuery.data.length > 0
                  ? roundWinnersQuery.data
                  : snapshot.finishedRounds
                ).map((r) => (
                  <div
                    key={`${r.roundIndex}-${r.sessionId ?? ""}`}
                    className="rounded-2xl border border-border bg-surface-raised p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-foreground">
                        Round {r.roundIndex}
                        {r.gameRuleKey
                          ? ` · ${getLocalizedRuleName(r.gameRuleKey, locale, r.gameRuleName)}`
                          : ""}
                      </span>
                      <span className="font-bold text-amber-500 tabular-nums">
                        {formatMoney(r.prizeAmount)} {CURRENCY}
                      </span>
                    </div>
                    {r.winners.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {r.winners.map((w) => (
                          <span
                            key={w.gameCartelaId}
                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-foreground tabular-nums"
                          >
                            🏆 #{w.cartelaNumber} (+{formatMoney(w.amount)} {CURRENCY})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-muted-foreground">{r.state || "Completed"}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Award, ChevronDown, ChevronUp, Clock, Hourglass, Layers, Sparkles, Ticket, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useBigGameCurrentQuery, useBigGameSlotRoundWinnersQuery } from "@/features/games";
import { ArenaRegistrationPanel } from "@/features/games/components/arena/arena-registration-panel";
import { LiveArenaView } from "@/features/games/components/live-arena-view";
import { RegistrationOpenCluster } from "@/features/games/components/top-bar/registration-open-cluster";
import { useRerenderAt } from "@/features/games/hooks/use-server-now";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { useWalletQuery } from "@/features/wallet";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function BigGameHubPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { data: bigGame, isLoading } = useBigGameCurrentQuery();
  const { data: wallet } = useWalletQuery();
  const [showAllRounds, setShowAllRounds] = useState(false);

  const session = bigGame?.session ?? null;
  const nextReg = bigGame?.nextRoundRegistration ?? null;
  const nowMs = useRerenderAt([
    session?.registrationOpensAt,
    session?.scheduledStartAt,
    session?.nextRoundStartsAt,
    nextReg?.scheduledStartAt,
  ]);

  const { data: slotWinners } = useBigGameSlotRoundWinnersQuery(
    session?.slotId ?? undefined,
    Boolean(session?.slotId && (showAllRounds || session?.status === "FINISHED")),
  );

  const tickets = wallet?.bigGameTicketBalance ?? bigGame?.bigGameTicketBalance ?? 0;

  // Determine exact Big Game lifecycle phase
  const regOpensMs = session?.registrationOpensAt ? new Date(session.registrationOpensAt).getTime() : NaN;
  const beforeRegOpens =
    session?.status === "READY" &&
    session.registrationOpen === false &&
    Number.isFinite(regOpensMs) &&
    regOpensMs > nowMs;

  const showLiveHost =
    session != null &&
    (session.status === "PLAYING" ||
      session.status === "CHECKING" ||
      session.status === "WINNER_WINDOW" ||
      session.status === "FINISHED" ||
      session.status === "NO_WINNER" ||
      session.status === "CANCELLED");

  return (
    <div className="space-y-3 pb-6">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-live-cluster-border bg-live-cluster px-3 py-2 shadow-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-[#F5C542]">
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black text-foreground">
              {bigGame?.bigGameName || t("bigGame")}
            </h1>
            <p className="truncate text-[10px] font-medium text-muted-foreground">
              Multi-round scheduled jackpot event
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-black tabular-nums text-amber-700 dark:text-[#F5C542]">
          <Ticket className="h-3.5 w-3.5" />
          <span>{tickets}</span>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-3xl border border-border bg-card" />
          ))}
        </div>
      ) : !bigGame || !session ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
            <Award className="h-7 w-7" />
          </div>
          <h2 className="text-base font-black text-foreground">No Scheduled Big Game</h2>
          <p className="text-xs text-muted-foreground">
            Big Game slots are announced ahead of draw time. Regular live rounds are running in
            the main Arena.
          </p>
          <Link
            href="/play"
            className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            Back to Live Arena
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Held waiting for regular live game to finish */}
          {bigGame.heldWaitingForLiveSlot && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3.5">
              <Hourglass className="mt-0.5 h-5 w-5 shrink-0 text-amber-500 animate-pulse" />
              <div className="text-xs">
                <p className="font-black text-foreground">Waiting for current Arena round to finish</p>
                <p className="mt-0.5 text-muted-foreground">
                  {bigGame.blockingLiveGame?.playCode
                    ? `Game #${bigGame.blockingLiveGame.playCode} is finishing — Big Game begins immediately after.`
                    : "Big Game starts as soon as the active Arena session concludes."}
                </p>
              </div>
            </div>
          )}

          {/* Primary Card Summary (when not inside LiveArenaView header yet) */}
          {!showLiveHost && (
            <div className="rounded-3xl border border-amber-500/40 bg-card p-4 shadow-md space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    <h2 className="text-sm font-black text-foreground">
                      {bigGame.bigGameName || "Friends Big Game"}
                      {session.roundCount && session.roundCount > 1
                        ? ` · Round ${session.roundIndex ?? 1}/${session.roundCount}`
                        : ""}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Rule:{" "}
                    {getLocalizedRuleName(
                      session.gameRule?.key,
                      locale,
                      session.gameRule?.name,
                    )}
                  </p>
                </div>

                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-600 dark:text-amber-300">
                  {beforeRegOpens ? "UPCOMING" : session.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface-raised p-3 text-center">
                <div>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">
                    Jackpot
                  </span>
                  <p className="text-xs font-black text-amber-500 tabular-nums">
                    {Number(session.fixedPrizeAmount ?? session.prizePool).toLocaleString()} {CURRENCY}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">
                    Entry Fee
                  </span>
                  <p className="text-xs font-black text-foreground tabular-nums">
                    {session.entryFee.toLocaleString()} {CURRENCY}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-muted-foreground">
                    Registered
                  </span>
                  <p className="text-xs font-black text-foreground tabular-nums">
                    {session.registeredCartelasCount ?? 0}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Before Registration Opens */}
          {beforeRegOpens && (
            <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2.5">
                <Clock className="h-5 w-5 text-amber-500" />
                <div>
                  <p className="text-xs font-black text-foreground">Registration opens shortly</p>
                  <p className="text-[11px] text-muted-foreground">
                    Prepare your wallet or Big Game tickets.
                  </p>
                </div>
              </div>
              <span className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-xs font-black tabular-nums text-amber-600 dark:text-amber-300">
                {formatDuration(Math.max(0, Math.ceil((regOpensMs - nowMs) / 1000)))}
              </span>
            </div>
          )}

          {/* Live / Winner / Finished Big Game Host */}
          {showLiveHost ? (
            <LiveArenaView sessionIdProp={session.id} sessionOverride={session} />
          ) : !beforeRegOpens && session.status === "READY" ? (
            <div className="space-y-2">
              <RegistrationOpenCluster
                session={session}
                ruleKey={session.gameRule?.key ?? session.ruleType ?? "ONE_LINE"}
                ruleName={getLocalizedRuleName(
                  session.gameRule?.key ?? session.ruleType ?? "ONE_LINE",
                  locale,
                  session.gameRule?.name,
                )}
                myRegisteredCount={0}
              />
              <ArenaRegistrationPanel session={session} wallet={wallet} />
            </div>
          ) : null}

          {/* Concurrent Next-Round Registration while Round N is Live */}
          {showLiveHost && nextReg && (
            <section className="space-y-3 rounded-3xl border-2 border-emerald-500/40 bg-card p-3.5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-foreground">
                    Register Next Round (R{nextReg.roundIndex ?? (session.roundIndex ?? 1) + 1})
                  </h3>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-300">
                  {Number(nextReg.fixedPrizeAmount ?? nextReg.prizePool).toLocaleString()} {CURRENCY}
                </span>
              </div>
              <ArenaRegistrationPanel session={nextReg} wallet={wallet} />
            </section>
          )}

          {/* Previous / Finished Rounds History & Detailed All-Rounds Winners */}
          {(bigGame.finishedRounds.length > 0 || bigGame.previousRound) && (
            <section className="rounded-3xl border border-border bg-card p-4 space-y-3">
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setShowAllRounds((v) => !v);
                }}
                className="flex w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" />
                  <span className="text-xs font-black uppercase tracking-wider text-foreground">
                    Completed Rounds ({bigGame.finishedRounds.length || 1})
                  </span>
                </div>
                {showAllRounds ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              <div className="space-y-2">
                {(slotWinners?.rounds ?? bigGame.finishedRounds).map((round) => (
                  <div
                    key={round.roundIndex}
                    className="rounded-2xl border border-border bg-surface-raised p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>Round {round.roundIndex}</span>
                      <span className="text-amber-500 tabular-nums">
                        {round.prizeAmount.toLocaleString()} {CURRENCY}
                      </span>
                    </div>
                    {"winnerResults" in round && round.winnerResults.length > 0 ? (
                      round.winnerResults.map((w) => (
                        <p key={w.gameCartelaId} className="text-[11px] text-foreground tabular-nums">
                          🏆 #{w.cartelaNumber} {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""} —{" "}
                          {w.amount.toLocaleString()} {CURRENCY}
                        </p>
                      ))
                    ) : "winners" in round && round.winners.length > 0 ? (
                      round.winners.map((w, idx) => (
                        <p key={idx} className="text-[11px] text-foreground tabular-nums">
                          🏆 #{w.cartelaNumber} {w.fullName ? `· ${w.fullName}` : ""} —{" "}
                          {w.amount.toLocaleString()} {CURRENCY}
                        </p>
                      ))
                    ) : (
                      <p className="text-[11px] text-muted-foreground">{round.status || "No winner"}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, ChevronUp, Flame, Hourglass, Loader2, LogIn, PlusCircle, Radio, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/use-auth";
import { useMyCartelas } from "@/features/cartelas";
import { getClaimBlocker, releaseClaimStores, useAutoBingo, useBingoClaims } from "@/features/claims";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { haptics } from "@/lib/telegram/haptics";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { useWinnerResultsQuery } from "../games.queries";
import type { GameSession } from "../games.types";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { initialLiveState, liveGameReducer } from "../live-state-engine";
import {
  isChainRoundPauseActive,
  resolveLivePresentationPhase,
  secondsUntilIso,
  shouldShowMissedRoundSplit,
} from "../live-presentation-phase";
import { useActiveSession } from "../hooks/use-active-session";
import { useArenaSocketSync } from "../hooks/use-arena-socket-sync";
import { useArenaMarks } from "../hooks/use-arena-marks";
import { useArenaFeatureFlags, useArenaLifecycleEffects, useClaimFeedback } from "../hooks/use-arena-effects";
import { BigGameAnnouncementBanner } from "./big-game-announcement-banner";
import { CalledBallStrip } from "./called-ball-strip";
import { LiveGameHeader } from "./live-game-header";
import { ChainRoundLadder } from "./chain-round-ladder";
import { WinnerWindowBanner } from "./winner-window-banner";
import { PhaseBanner } from "./ui/phase-banner";
import { ArenaCartelaList } from "./arena/arena-cartela-list";
import { ArenaIdleView } from "./arena/arena-idle-view";
import { ArenaRegistrationPanel } from "./arena/arena-registration-panel";
import { MissedLiveGamePreview } from "./arena/missed-live-game-preview";

// Overlays load on demand (and keep canvas-confetti out of the initial chunk).
const CallerBoardModal = dynamic(() => import("./caller-board-modal").then((m) => m.CallerBoardModal), { ssr: false });
const WinnerDialog = dynamic(() => import("./winner-dialog").then((m) => m.WinnerDialog), { ssr: false });

const BALL_PHASES = new Set(["liveWaitingFirstBall", "liveCalling", "winnerWindow", "checking", "interRoundPause", "review"]);

interface LiveArenaViewProps {
  /** Deep link `/play/:sessionId`: show exactly this session. */
  sessionIdProp?: string;
  /** Authoritative snapshot from a parent host (e.g., `/play/big-game`). */
  sessionOverride?: GameSession | null;
  showBackButton?: boolean;
}

export function LiveArenaView({
  sessionIdProp,
  sessionOverride,
  showBackButton = false,
}: LiveArenaViewProps) {
  const { session, operations, nowMs, isLoading } = useActiveSession(sessionIdProp, sessionOverride);

  if (isLoading && !session) {
    return (
      <div className="space-y-3 py-2" aria-busy="true">
        <div className="h-24 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-20 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-72 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    );
  }

  if (!session || session.status === "NEXT") {
    return (
      <div className="space-y-3">
        {!sessionIdProp && !sessionOverride && <BigGameAnnouncementBanner />}
        <ArenaIdleView queue={operations?.queue ?? []} />
      </div>
    );
  }

  return (
    <LiveArenaActiveSession
      key={session.id}
      session={session}
      operations={operations}
      nowMs={nowMs}
      isDeepLinkedSession={Boolean(sessionIdProp || sessionOverride)}
      isOverrideHost={Boolean(sessionOverride)}
      showBackButton={showBackButton}
    />
  );
}

interface LiveArenaActiveSessionProps {
  session: GameSession;
  operations: ReturnType<typeof useActiveSession>["operations"];
  nowMs: number;
  isDeepLinkedSession: boolean;
  isOverrideHost: boolean;
  showBackButton: boolean;
}

function LiveArenaActiveSession({
  session,
  operations,
  nowMs,
  isDeepLinkedSession,
  isOverrideHost,
  showBackButton,
}: LiveArenaActiveSessionProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("arena");
  const sessionId = session.id;
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();
  const { autoMark, autoBingo } = useArenaFeatureFlags();

  const { data: allMyCartelas = [], isLoading: cartelasLoading } = useMyCartelas(sessionId);
  const myCartelas = useMemo(
    () => allMyCartelas.filter((c) => c.sessionId === sessionId && c.status !== "CANCELLED"),
    [allMyCartelas, sessionId],
  );
  const myCartelaIds = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const rule = session.gameRule?.key ?? session.ruleType ?? "ONE_LINE";
  const marksPersistenceKey = `${user?.id ?? "guest"}:${sessionId}`;
  const { evaluations, cellsById, calledOnCardKeys, toggleMark } = useArenaMarks(
    myCartelas,
    liveState.calledNumbersSet,
    rule,
    autoMark,
    marksPersistenceKey,
  );

  const [lastFinishedChainRound, setLastFinishedChainRound] = useState<ChainRoundEvent | null>(null);
  const [spectateOverride, setSpectateOverride] = useState(false);
  const [manualAddOpen, setManualAddOpen] = useState(false);

  useArenaSocketSync({
    sessionId,
    myCartelaIds,
    dispatch,
    onChainRoundFinished: setLastFinishedChainRound,
  });

  useEffect(() => {
    releaseClaimStores(sessionId);
  }, [sessionId]);

  const { store: claimStore, claims } = useBingoClaims(sessionId);
  useEffect(() => {
    myCartelas.forEach((c) => claimStore?.syncCardStatus(c.id, c.status));
  }, [myCartelas, claimStore]);

  useArenaLifecycleEffects(sessionId, session.status);
  useClaimFeedback(sessionId);
  useTelegramBackButton(() => router.replace("/play"), showBackButton);

  const calledCount = Math.max(liveState.calledBalls.length, session.calledNumbersCount ?? 0);
  const phase = resolveLivePresentationPhase({ game: session, calledNumbersCount: calledCount, nowMs });
  const isChainPause = isChainRoundPauseActive(session, nowMs);
  const winnerWindowEndsAt = liveState.winnerWindowEndsAt ?? session.winnerWindowEndsAt ?? null;

  const claimsOpen =
    getClaimBlocker({
      gameStatus: session.status,
      cardStatus: "REGISTERED",
      claimPhase: "idle",
      calledCount,
      nowMs,
      winnerWindowEndsAt,
      isChainPause,
    }) === null;

  const handleClaim = useCallback(
    (gameCartelaId: string) => {
      haptics.impact("heavy");
      claimStore?.claim(gameCartelaId, "MANUAL");
    },
    [claimStore],
  );

  useAutoBingo({
    enabled: autoBingo,
    sessionId,
    cartelas: myCartelas,
    cellsById,
    calledNumbers: liveState.calledNumbersSet,
    highestOrder: liveState.highestOrder,
    rule,
    claimsOpen,
  });

  // Round result dialog: once per finished session, from the finished payload or the API.
  const isFinished = session.status === "FINISHED";
  const { data: fetchedResults } = useWinnerResultsQuery(sessionId, isFinished && !session.winnerResults?.length);
  const winnerResults = session.winnerResults?.length ? session.winnerResults : (fetchedResults ?? []);
  const [dismissedResultsFor, setDismissedResultsFor] = useState<string | null>(null);
  const showResults = isFinished && winnerResults.length > 0 && dismissedResultsFor !== sessionId;

  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const openBoard = useCallback(() => setIsBoardOpen(true), []);
  const closeBoard = useCallback(() => setIsBoardOpen(false), []);

  if (phase === "noActiveGame") {
    return (
      <div className="space-y-3">
        {!isDeepLinkedSession && <BigGameAnnouncementBanner />}
        <ArenaIdleView queue={operations?.queue ?? []} />
      </div>
    );
  }

  const lastBall = liveState.calledBalls[liveState.calledBalls.length - 1] ?? null;
  const oneAwayCount = evaluations.filter((e) => e.evalResult.isOneAway).length;
  const isPlaying = session.status === "PLAYING" || session.status === "CHECKING";
  const noWinnerGraceSeconds = secondsUntilIso(session.noWinnerGraceEndsAt, nowMs);
  const nextRegistration =
    operations?.registrationOpenGame && operations.registrationOpenGame.id !== session.id
      ? operations.registrationOpenGame
      : null;

  const missedRoundEligible = shouldShowMissedRoundSplit({
    isDeepLinkedSession,
    game: session,
    phase,
    myCartelasCount: myCartelas.length,
    myCartelasLoading: isAuthenticated && cartelasLoading,
    nextRegistration,
  });
  const showMissedRoundSplit = missedRoundEligible && !spectateOverride;
  const canJoinInPlayManual =
    session.operationMode === "MANUAL" &&
    session.status === "PLAYING" &&
    !isChainPause;

  return (
    <div className="space-y-3 pb-4">
      {!isDeepLinkedSession && <BigGameAnnouncementBanner />}

      {showMissedRoundSplit && nextRegistration ? (
        <>
          <MissedLiveGamePreview
            liveGame={session}
            phase={phase}
            calledBalls={liveState.calledBalls}
            isSpectatingFull={false}
            onToggleSpectate={() => setSpectateOverride(true)}
          />
          <ArenaRegistrationPanel session={nextRegistration} wallet={wallet} />
        </>
      ) : (
        <>
          {missedRoundEligible && (
            <MissedLiveGamePreview
              liveGame={session}
              phase={phase}
              calledBalls={liveState.calledBalls}
              isSpectatingFull
              onToggleSpectate={() => setSpectateOverride(false)}
            />
          )}

          <LiveGameHeader
            gameCode={String(session.playCode ?? session.gameNumber ?? "")}
            ruleName={getLocalizedRuleName(rule, locale, session.gameRule?.name)}
            prizeAmount={session.prizePool}
            registeredCount={session.registeredCartelasCount ?? 0}
            phase={phase}
            roundIndex={session.roundIndex}
            roundCount={session.isChainGame ? session.roundCount : undefined}
          />

          {operations?.bigGameLiveElsewhere && operations.bigGameLiveElsewhere.sessionId !== session.id && !isOverrideHost && (
            <Link
              href="/play/big-game"
              onClick={() => haptics.selection()}
              className="flex items-center justify-between rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-black text-amber-700 dark:text-amber-300"
            >
              <span>🏆 {t("bigGameLive")}</span>
              <span aria-hidden>→</span>
            </Link>
          )}

          <ChainRoundLadder session={session} lastFinishedRound={lastFinishedChainRound} />

          {phase === "registrationOpen" && <ArenaRegistrationPanel session={session} wallet={wallet} />}

          {phase === "preparingGame" && (
            <PhaseBanner tone="warn" pulse icon={<Hourglass className="h-5 w-5" />} title={t("preparingTitle")} body={t("preparingBody")} />
          )}
          {phase === "liveWaitingFirstBall" && (
            <PhaseBanner tone="warn" icon={<Radio className="h-5 w-5" />} title={t("firstBallTitle")} body={t("firstBallBody")} />
          )}
          {liveState.checking && (phase === "liveCalling" || phase === "checking") && (
            <PhaseBanner
              tone="warn"
              pulse
              icon={<Loader2 className="h-5 w-5 animate-spin" />}
              title={liveState.checking.isMine ? t("checkingMine") : t("checkingOther", { number: liveState.checking.cartelaNumber ?? "?" })}
              body={t("callingPausedBody")}
            />
          )}
          {(phase === "winnerWindow" || phase === "interRoundPause") && (
            <WinnerWindowBanner
              endsAt={phase === "interRoundPause" ? session.roundPausedUntil : winnerWindowEndsAt}
              isChainPause={phase === "interRoundPause"}
            />
          )}
          {isPlaying && noWinnerGraceSeconds > 0 && phase !== "winnerWindow" && (
            <PhaseBanner
              tone="warn"
              pulse
              icon={<Hourglass className="h-5 w-5" />}
              title={`Final claim window (${noWinnerGraceSeconds}s)`}
              body="All 75 numbers have been drawn — claim any completed BINGO before the round closes."
            />
          )}
          {phase === "review" && (
            <PhaseBanner
              title={session.status === "NO_WINNER" ? t("noWinnerTitle") : t("roundFinishedTitle")}
              body={t("nextGameSoon")}
              action={
                winnerResults.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setDismissedResultsFor(null)}
                    className="shrink-0 rounded-xl bg-purple-800 px-3 py-2 text-[11px] font-black text-white dark:bg-amber-500 dark:text-slate-950"
                  >
                    {t("viewResults")}
                  </button>
                ) : undefined
              }
            />
          )}
          {(phase === "cancelled" || phase === "noPlayersJoined") && (
            <PhaseBanner
              tone="danger"
              icon={<XCircle className="h-5 w-5" />}
              title={phase === "noPlayersJoined" ? t("noPlayersTitle") : t("cancelledTitle")}
              body={t("refundedBody")}
            />
          )}

          {BALL_PHASES.has(phase) && (
            <CalledBallStrip
              balls={liveState.calledBalls}
              nextAutoCallAt={isPlaying ? session.nextAutoCallAt : null}
              isPaused={isPlaying && (liveState.checking != null || !session.nextAutoCallAt) && calledCount > 0}
              onOpenBoard={openBoard}
            />
          )}

          {canJoinInPlayManual && (
            <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-card p-3">
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setManualAddOpen((v) => !v);
                }}
                className="flex w-full items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300"
              >
                <span className="flex items-center gap-1.5">
                  <PlusCircle className="h-4 w-4" />
                  {myCartelas.length > 0 ? "Add More Cartelas (Manual Mode)" : "Join This Round (Manual Mode)"}
                </span>
                {manualAddOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {manualAddOpen && <ArenaRegistrationPanel session={session} wallet={wallet} inPlayMode />}
            </div>
          )}

          {nextRegistration && phase !== "registrationOpen" && !missedRoundEligible && (
            <Link
              href={`/play/${nextRegistration.id}`}
              onClick={() => haptics.selection()}
              className="flex items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-black text-emerald-800 dark:text-emerald-200"
            >
              <span>{t("nextGameOpen")}</span>
              <span aria-hidden>→</span>
            </Link>
          )}

          {oneAwayCount > 0 && claimsOpen && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-500/50 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
              <Flame className="h-4 w-4" />
              {t("oneAwayCount", { count: oneAwayCount })}
            </div>
          )}

          {myCartelas.length === 0 && BALL_PHASES.has(phase) && (
            <PhaseBanner
              title={t("spectatingTitle")}
              body={t("spectatingBody")}
              action={
                !isAuthenticated ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      openAuthModal("guest_prompt");
                    }}
                    className="flex shrink-0 items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-[11px] font-black text-slate-950"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Sign In
                  </button>
                ) : undefined
              }
            />
          )}

          <ArenaCartelaList
            entries={evaluations}
            calledOnCardKeys={calledOnCardKeys}
            lastCalledNumber={lastBall?.number ?? null}
            claims={claims}
            claimsOpen={claimsOpen}
            onToggleMark={toggleMark}
            onClaim={handleClaim}
          />
        </>
      )}

      {isBoardOpen && (
        <CallerBoardModal
          isOpen
          onClose={closeBoard}
          calledNumbersSet={liveState.calledNumbersSet}
          lastCalledNumber={lastBall?.number ?? null}
        />
      )}

      {showResults && (
        <WinnerDialog
          results={winnerResults}
          sessionId={sessionId}
          slotId={session.slotId}
          isChainGame={session.isChainGame}
          isBigGame={session.isBigGame}
          onClose={() => setDismissedResultsFor(sessionId)}
        />
      )}
    </div>
  );
}

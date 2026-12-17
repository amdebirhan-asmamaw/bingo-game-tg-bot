"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowRight, ChevronDown, ChevronUp, Hourglass, LogIn, PlusCircle, Radio, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/use-auth";
import { useMyCartelas } from "@/features/cartelas";
import { getClaimBlocker, releaseClaimStores, useAutoBingo, useBingoClaims } from "@/features/claims";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import {
  normalizeChainPlayableCartelas,
  resolveChainRoundForCartela,
} from "../chain-round-results";
import { isTerminalStatus } from "../games.mappers";
import { useChainRoundsQuery, useRegistrationStateQuery } from "../games.queries";
import type { GameSession } from "../games.types";
import { dismissFinishedSession, useActiveSession } from "../hooks/use-active-session";
import { useArenaFeatureFlags, useArenaLifecycleEffects, useClaimFeedback } from "../hooks/use-arena-effects";
import { useArenaMarks } from "../hooks/use-arena-marks";
import { useArenaSocketSync } from "../hooks/use-arena-socket-sync";
import { useChainRoundGate } from "../hooks/use-chain-round-gate";
import { useClosingReconcile } from "../hooks/use-closing-reconcile";
import { useNextGameCountdown } from "../hooks/use-next-game-countdown";
import { useRerenderAt } from "../hooks/use-server-now";
import { useRoundWinners } from "../hooks/use-round-winners";
import {
  isChainRoundPauseActive,
  resolveLivePresentationPhase,
  secondsUntilIso,
  shouldShowMissedRoundSplit,
} from "../live-presentation-phase";
import { initialLiveState, liveGameReducer } from "../live-state-engine";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { buildAllRoundsWinnerGroups, resolveChainFinalRoundsView } from "../winner-results-display";
import {
  ArenaCartelaList,
} from "./arena/arena-cartela-list";
import { ArenaIdleView } from "./arena/arena-idle-view";
import { ArenaRegistrationPanel } from "./arena/arena-registration-panel";
import { CalledBallStrip, type StripClaimSummary } from "./called-ball-strip";
import { CollapsibleLiveTopSection } from "./top-bar/collapsible-live-top-section";
import { RegistrationOpenCluster } from "./top-bar/registration-open-cluster";
import { PhaseBanner } from "./ui/phase-banner";
import { WinnerWindowBanner } from "./winner-window-banner";

/** How long the final review waits for the last chain round's winners before offering Retry. */
const CHAIN_FINAL_ROUND_WAIT_MS = 30_000;

const WinnerDialog = dynamic(() => import("./winner-dialog").then((m) => m.WinnerDialog), { ssr: false });
// Panels for rarer phases (missed game, round end, big-game prompts): loaded on demand so
// they stay out of the arena's first bundle. The idle and registration views stay static
// because they are the first screen most players see.
const MissedLiveGamePreview = dynamic(
  () => import("./arena/missed-live-game-preview").then((m) => m.MissedLiveGamePreview),
  { ssr: false },
);
const MissedRoundFlowCard = dynamic(
  () => import("./arena/missed-round-flow-card").then((m) => m.MissedRoundFlowCard),
  { ssr: false },
);
const RoundFinishedBanner = dynamic(
  () => import("./arena/round-finished-banner").then((m) => m.RoundFinishedBanner),
  { ssr: false },
);
const BigGameAnnouncementBanner = dynamic(
  () => import("./big-game-announcement-banner").then((m) => m.BigGameAnnouncementBanner),
  { ssr: false },
);
const BigGameLivePromptBanner = dynamic(
  () => import("./big-game-live-prompt-banner").then((m) => m.BigGameLivePromptBanner),
  { ssr: false },
);

const BALL_PHASES = new Set([
  "liveWaitingFirstBall",
  "liveCalling",
  "winnerWindow",
  "checking",
  "interRoundPause",
  "review",
]);

interface LiveArenaViewProps {
  sessionIdProp?: string;
  sessionOverride?: GameSession | null;
  showBackButton?: boolean;
}

export function LiveArenaView({
  sessionIdProp,
  sessionOverride,
  showBackButton = false,
}: LiveArenaViewProps) {
  const router = useRouter();
  const { session, operations, nowMs, isLoading, advance } = useActiveSession(sessionIdProp, sessionOverride);

  // After the post-game hold: follow mode switches in place; a pinned /play/:id
  // returns to /play, which then skips the finished game. Big Game hosts
  // (sessionOverride) run their own round flow.
  const handleAdvance = useCallback(
    (finishedSessionId: string) => {
      if (sessionIdProp) {
        dismissFinishedSession(finishedSessionId);
        router.replace("/play");
      } else {
        advance(finishedSessionId);
      }
    },
    [sessionIdProp, router, advance],
  );

  if (isLoading && !session) {
    return (
      <div className="space-y-2 py-1" aria-busy="true">
        <div className="h-16 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="h-14 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="grid grid-cols-2 gap-1.5">
          <div className="aspect-square animate-pulse rounded-xl border border-border bg-card" />
          <div className="aspect-square animate-pulse rounded-xl border border-border bg-card" />
        </div>
      </div>
    );
  }

  if (!session || session.status === "NEXT") {
    return (
      <div className="space-y-2.5">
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
      onAdvance={sessionOverride ? undefined : handleAdvance}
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
  /** Move past this (finished) session to the next game. */
  onAdvance?: (finishedSessionId: string) => void;
}

function LiveArenaActiveSession({
  session,
  operations,
  nowMs,
  isDeepLinkedSession,
  isOverrideHost,
  showBackButton,
  onAdvance,
}: LiveArenaActiveSessionProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("arena");
  const sessionId = session.id;
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();
  const { autoMark, autoBingo } = useArenaFeatureFlags();

  const { data: allMyCartelas = [], isLoading: cartelasLoading } = useMyCartelas(sessionId);
  // Earlier chain-round winners are playable again (mobile `normalizeChainPlayableCartelas`).
  // Keyed on primitives: the session object is replaced on every ball.
  const {
    isChainGame: sessionIsChain,
    status: sessionStatus,
    roundIndex: sessionRoundIndex,
    currentRound: sessionCurrentRound,
    roundPausedUntil: sessionRoundPausedUntil,
    roundResults: sessionRoundResults,
  } = session;
  const myCartelas = useMemo(
    () =>
      normalizeChainPlayableCartelas(
        allMyCartelas.filter((c) => c.sessionId === sessionId && c.status !== "CANCELLED"),
        {
          isChainGame: sessionIsChain,
          status: sessionStatus,
          roundIndex: sessionRoundIndex,
          currentRound: sessionCurrentRound,
          roundPausedUntil: sessionRoundPausedUntil,
          roundResults: sessionRoundResults,
        },
      ),
    [
      allMyCartelas,
      sessionId,
      sessionIsChain,
      sessionStatus,
      sessionRoundIndex,
      sessionCurrentRound,
      sessionRoundPausedUntil,
      sessionRoundResults,
    ],
  );
  const myCartelaIds = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const isChainGame = Boolean(session.isChainGame);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  // The chain plan is refetched on every round event, so it names the current round's
  // pattern before the session detail catches up.
  const { data: chainPlan, isLoading: chainPlanLoading, isFetching: chainPlanFetching } = useChainRoundsQuery(
    sessionId,
    isChainGame,
  );
  const isTerminalReview =
    session.status === "FINISHED" || session.status === "NO_WINNER";
  const currentRoundPlan = isChainGame
    ? isTerminalReview
      ? (chainPlan?.find((r) => r.roundIndex === currentRound) ??
        [...(chainPlan ?? [])].reverse().find((r) => r.isDecided !== false))
      : chainPlan?.find((r) => r.roundIndex === currentRound && !r.isDecided)
    : undefined;
  const rule =
    currentRoundPlan?.gameRule?.key ??
    currentRoundPlan?.gameRuleKey ??
    session.gameRule?.key ??
    session.ruleType ??
    "ONE_LINE";
  const ruleName = getLocalizedRuleName(
    rule,
    locale,
    currentRoundPlan?.gameRule?.name ?? currentRoundPlan?.gameRuleName ?? session.gameRule?.name,
  );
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
  const [gameInfoExpanded, setGameInfoExpanded] = useState(false);
  /** `round`: a specific chain round in All Rounds; `interRound`: the just-finished round's winners. */
  const [boards, setBoards] = useState<{
    round: number | null;
    cartelaNumber: number | null;
    interRound: boolean;
    autoCloseAt: string | null;
  } | null>(null);

  const calledCount = Math.max(liveState.calledBalls.length, session.calledNumbersCount ?? 0);
  const blockingLiveGameExists = Boolean(
    operations &&
      ((operations.liveGame &&
        operations.liveGame.id !== sessionId &&
        !isTerminalStatus(operations.liveGame.status)) ||
        (operations.checkingGame && operations.checkingGame.id !== sessionId)),
  );
  const phase = resolveLivePresentationPhase({
    game: session,
    calledNumbersCount: calledCount,
    nowMs,
    blockingLiveGameExists,
  });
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
  const isLiveSpectatorWindow =
    phase === "liveWaitingFirstBall" ||
    phase === "liveCalling" ||
    phase === "checking" ||
    phase === "winnerWindow";
  const settlingMissedOwnership = Boolean(
    !isDeepLinkedSession &&
      isAuthenticated &&
      cartelasLoading &&
      nextRegistration &&
      isLiveSpectatorWindow,
  );

  // Remember whether this player stayed in missed-round split for this unowned live game:
  // when it finishes, hand off smoothly to `nextRegistration` without hijacking via Review banner.
  const [missedOverlapActive, setMissedOverlapActive] = useState(false);
  if (showMissedRoundSplit && !missedOverlapActive) {
    setMissedOverlapActive(true);
  } else if ((myCartelas.length > 0 || spectateOverride) && missedOverlapActive) {
    setMissedOverlapActive(false);
  }

  const shouldAutoHandoffMissedRound = Boolean(
    !isDeepLinkedSession &&
      !isOverrideHost &&
      !spectateOverride &&
      myCartelas.length === 0 &&
      nextRegistration &&
      isTerminalStatus(session.status) &&
      (missedOverlapActive || !cartelasLoading),
  );
  useEffect(() => {
    if (shouldAutoHandoffMissedRound && onAdvance) {
      onAdvance(sessionId);
    }
  }, [shouldAutoHandoffMissedRound, onAdvance, sessionId]);

  const { data: activeRegState } = useRegistrationStateQuery(
    sessionId,
    phase === "registrationOpen" || phase === "liveCalling" || phase === "liveWaitingFirstBall" || phase === "preparingGame",
    false,
  );
  const { data: nextRegState } = useRegistrationStateQuery(
    nextRegistration?.id,
    Boolean(nextRegistration && (showMissedRoundSplit || shouldAutoHandoffMissedRound)),
    showMissedRoundSplit,
  );

  const isAutoCalling =
    (session.status === "PLAYING" || session.status === "CHECKING") && liveState.checking == null;

  const { resync } = useArenaSocketSync({
    sessionId,
    registrationSessionId: nextRegistration?.id ?? null,
    // Keep socket in `games:public` while registering in missed-round split (and while
    // ownership settles for an overlap) so live preview balls and next-round updates flow live.
    joinRoom: !showMissedRoundSplit && !settlingMissedOwnership,
    myCartelaIds,
    dispatch,
    nextAutoCallAt: isAutoCalling ? (session.nextAutoCallAt ?? null) : null,
    onChainRoundFinished: setLastFinishedChainRound,
  });
  // Stable handlers for the memoized ball strip (it would otherwise re-render on every arena render).
  const handleStripResync = useCallback(() => void resync(true), [resync]);
  const handleToggleGameInfo = useCallback(() => setGameInfoExpanded((v) => !v), []);

  // A gap in ball orders means a missed socket event: re-fetch the authoritative list.
  useEffect(() => {
    if (liveState.syncGapDetected) void resync(true);
  }, [liveState.syncGapDetected, resync]);

  useEffect(() => {
    releaseClaimStores(sessionId);
  }, [sessionId]);

  const { store: claimStore, claims } = useBingoClaims(sessionId);
  // New chain round (event missed or not): every card may claim again.
  const claimRoundRef = useRef(currentRound);
  useEffect(() => {
    if (currentRound > claimRoundRef.current) claimStore?.resetRound();
    claimRoundRef.current = currentRound;
  }, [currentRound, claimStore]);
  useEffect(() => {
    myCartelas.forEach((c) => claimStore?.syncCardStatus(c.id, c.status));
  }, [myCartelas, claimStore]);

  useArenaLifecycleEffects(
    sessionId,
    session.status,
    liveState.winnerWindowEndsAt ?? session.winnerWindowEndsAt ?? null,
  );
  useClaimFeedback(sessionId);
  useTelegramBackButton(() => router.replace("/play"), showBackButton);

  const isChainPause = isChainRoundPauseActive(session, nowMs);
  const winnerWindowEndsAt = liveState.winnerWindowEndsAt ?? session.winnerWindowEndsAt ?? null;
  // The socket may announce the window before the session query: re-evaluate at its end too.
  const socketDeadlineNow = useRerenderAt([liveState.winnerWindowEndsAt]);
  const claimNowMs = Math.max(nowMs, socketDeadlineNow);

  // Chain rounds: BINGO arms after the round's first new ball; old-ball patterns aren't ready.
  const { roundArmed, entries: arenaEntries } = useChainRoundGate({
    sessionId,
    isChainGame,
    currentRound,
    liveState,
    dispatch,
    roundResults: chainPlan?.length ? chainPlan : session.roundResults,
    evaluations,
    cellsById,
  });

  const claimsOpen =
    getClaimBlocker({
      gameStatus: session.status,
      cardStatus: "REGISTERED",
      claimPhase: "idle",
      calledCount,
      nowMs: claimNowMs,
      winnerWindowEndsAt,
      isChainPause,
      roundArmed,
    }) === null;

  // Overdue closing transition (missed socket event): pull server state with backoff.
  useClosingReconcile({
    session,
    winnerWindowEndsAt,
    claimChecking: liveState.checking != null,
    resyncBalls: resync,
  });

  const handleClaim = useCallback(
    (gameCartelaId: string) => {
      // Defense in depth: the pill is disabled, but never submit while claims are closed.
      if (!claimsOpen) return;
      haptics.impact("heavy");
      claimStore?.claim(gameCartelaId, "MANUAL");
    },
    [claimStore, claimsOpen],
  );

  const readyCartelaIds = useMemo(
    () => new Set(arenaEntries.filter((e) => e.progress.hasLocalPatternComplete).map((e) => e.cartela.id)),
    [arenaEntries],
  );
  useAutoBingo({
    enabled: autoBingo,
    sessionId,
    cartelas: myCartelas,
    readyCartelaIds,
    highestOrder: liveState.highestOrder,
    claimsOpen,
  });

  const latestCalledBall = liveState.calledBalls[liveState.calledBalls.length - 1] ?? null;
  const {
    isInterRoundPause,
    finishedRound,
    finishedRoundPlan,
    finishedRoundWinners,
    finalRoundIndex,
    chainWinners,
    chainWinnersFailed,
    winnerResultsFailed,
    terminalHistoryIncomplete,
    bigGameWinners,
    bigGameWinnersLoading,
    bigGameWinnersFailed,
    interRound,
    interRoundResults,
    winnerResults,
    terminalModalResults,
    terminalMissingNumbers,
    isLoadingResults,
    isFetchingResults,
    refetchWinners,
  } = useRoundWinners({
    sessionId,
    session,
    phase,
    currentRound,
    isChainGame,
    chainPlan,
    chainPlanLoading,
    chainPlanFetching,
    lastFinishedChainRound,
    myCartelas,
    lastCalledNumber:
      !isChainGame && latestCalledBall
        ? { letter: latestCalledBall.letter, number: latestCalledBall.number }
        : null,
    onAutoShow: ({ kind, roundIndex, autoCloseAt }) => {
      if (showMissedRoundSplit || shouldAutoHandoffMissedRound) return;
      setBoards((prev) =>
        kind === "interRound"
          ? { round: null, cartelaNumber: null, interRound: true, autoCloseAt }
          : prev && !prev.interRound
            ? prev
            : { round: roundIndex, cartelaNumber: null, interRound: false, autoCloseAt },
      );
    },
  });

  const clearBoardsAutoClose = useCallback(() => {
    setBoards((prev) => (prev?.autoCloseAt ? { ...prev, autoCloseAt: null } : prev));
  }, []);

  const openBoards = useCallback(
    (roundIndex: number | null = null, cartelaNumber: number | null = null) => {
      let resolvedRound = roundIndex;
      if (resolvedRound == null && cartelaNumber != null && isChainGame) {
        const inActiveRound = winnerResults.some((w) => w.cartelaNumber === cartelaNumber);
        if (!inActiveRound) {
          const allKnownRounds = [
            ...(chainWinners?.rounds ?? []),
            ...(chainPlan ?? []),
            ...(session.roundResults ?? []),
          ];
          resolvedRound = resolveChainRoundForCartela(cartelaNumber, allKnownRounds);
        }
      }
      setBoards({ round: resolvedRound, cartelaNumber, interRound: false, autoCloseAt: null });
    },
    [isChainGame, winnerResults, chainWinners, chainPlan, session.roundResults],
  );

  // The round winners popup belongs to the pause: hidden once the next round starts.
  const visibleBoards = boards?.interRound && !isInterRoundPause ? null : boards;
  // Mobile `_onChainRoundResumed`: the pause popup is dismissed when the next round starts,
  // so it can never re-open (or flash closed) at the following pause.
  const [boardsPauseState, setBoardsPauseState] = useState(isInterRoundPause);
  if (boardsPauseState !== isInterRoundPause) {
    setBoardsPauseState(isInterRoundPause);
    if (!isInterRoundPause && boards?.interRound) setBoards(null);
  }

  // Mobile `SoundEvent.roundTransition` + "new pattern" sheet: announce each resumed chain
  // round once (socket `chain:round_started` or local pause expiry / resync alike).
  const wasChainPauseRef = useRef(isChainPause);
  const announcedRoundRef = useRef<string | null>(null);
  useEffect(() => {
    const wasPaused = wasChainPauseRef.current;
    wasChainPauseRef.current = isChainPause;
    if (!isChainGame || !wasPaused || isChainPause || session.status !== "PLAYING") return;
    const key = `${sessionId}:${currentRound}`;
    if (announcedRoundRef.current === key) return;
    announcedRoundRef.current = key;
    soundEffects.playOnce("game_start", `${sessionId}:round:${currentRound}`);
    haptics.notification("success");
    toast(t("chainRoundStarted", { index: currentRound, pattern: ruleName }), { duration: 4_000 });
  }, [isChainGame, isChainPause, session.status, sessionId, currentRound, ruleName, t]);

  // Post-game hold; never moves on while the player is looking at the winning boards.
  const { secondsLeft: advanceSeconds, nextSession } = useNextGameCountdown(
    session,
    operations,
    onAdvance,
    visibleBoards != null,
  );
  const nextGameLabel = nextSession
    ? t("nextGameIn", { seconds: advanceSeconds })
    : t("waitingNextGame");
  // With no next game yet, the same action returns to the games list.
  const handleContinue = onAdvance ? () => onAdvance(session.id) : undefined;
  const continueLabel = nextSession ? t("continue") : t("backToGames");

  const isReviewPhase = phase === "review";
  const terminalAllRoundGroups = useMemo(() => {
    if (!isReviewPhase || (!isChainGame && !session.isBigGame)) return [];
    return buildAllRoundsWinnerGroups({
      isChainGame,
      isBigGame: Boolean(session.isBigGame),
      chainRounds: chainWinners,
      chainPlan,
      bigGameRounds: bigGameWinners,
      sessionRoundResults: session.roundResults,
      activeResults: winnerResults,
      activeRoundIndex: finalRoundIndex,
      activePendingNumbers: terminalMissingNumbers,
      roundCount: session.roundCount,
    });
  }, [
    isReviewPhase,
    isChainGame,
    session.isBigGame,
    chainWinners,
    chainPlan,
    bigGameWinners,
    session.roundResults,
    winnerResults,
    finalRoundIndex,
    terminalMissingNumbers,
    session.roundCount,
  ]);
  const chainExpectedFinalReady =
    !isChainGame ||
    !isReviewPhase ||
    session.status === "CANCELLED" ||
    terminalAllRoundGroups.some((g) => g.roundIndex >= finalRoundIndex);
  const chainAllRoundsLoading = Boolean(
    isChainGame &&
      isReviewPhase &&
      !chainWinnersFailed &&
      (isLoadingResults || isFetchingResults) &&
      (!chainExpectedFinalReady || terminalAllRoundGroups.length === 0 || terminalHistoryIncomplete),
  );
  // Never show [R1, R2] as the final list while the final round is still finalizing.
  const finalRoundsWaitKey =
    isChainGame && isReviewPhase && !chainExpectedFinalReady ? `${sessionId}:${finalRoundIndex}` : null;
  const [expiredFinalWaitKey, setExpiredFinalWaitKey] = useState<string | null>(null);
  useEffect(() => {
    if (!finalRoundsWaitKey) return;
    const timer = setTimeout(() => setExpiredFinalWaitKey(finalRoundsWaitKey), CHAIN_FINAL_ROUND_WAIT_MS);
    return () => clearTimeout(timer);
  }, [finalRoundsWaitKey]);
  const chainFinalView =
    isChainGame && isReviewPhase
      ? resolveChainFinalRoundsView({
          groups: terminalAllRoundGroups,
          finalRoundIndex,
          waitExpired: expiredFinalWaitKey != null && expiredFinalWaitKey === finalRoundsWaitKey,
        })
      : { groups: terminalAllRoundGroups, awaitingFinal: false, finalMissing: false };
  const retryAllRounds = useCallback(() => {
    setExpiredFinalWaitKey(null);
    refetchWinners();
  }, [refetchWinners]);
  // Mobile "Game Finished" banner: the player's winnings across every chain round.
  const myChainTotal = useMemo(
    () =>
      isChainGame
        ? terminalAllRoundGroups.reduce(
            (sum, g) => sum + g.winnerResults.filter((w) => w.isMine).reduce((s, w) => s + w.amount, 0),
            0,
          )
        : 0,
    [isChainGame, terminalAllRoundGroups],
  );
  const chainRecapRounds = useMemo(() => {
    if (!isChainGame || !isReviewPhase) return undefined;
    if (terminalAllRoundGroups.length > 0 && chainExpectedFinalReady) {
      return terminalAllRoundGroups.map((g) => ({
        roundIndex: g.roundIndex,
        outcome: g.outcome ?? g.status,
        state: g.status,
        prizeAmount: g.prizeAmount,
        gameRuleKey: g.gameRuleKey,
        gameRuleName: g.gameRuleName,
        winners: g.winnerResults.map((w) => ({
          gameCartelaId: w.gameCartelaId,
          cartelaNumber: w.cartelaNumber,
          amount: w.amount,
        })),
      }));
    }
    return chainPlan?.length
      ? chainPlan.filter((r) => r.isDecided !== false)
      : (session.roundResults ?? []);
  }, [
    isChainGame,
    isReviewPhase,
    terminalAllRoundGroups,
    chainExpectedFinalReady,
    chainPlan,
    session.roundResults,
  ]);
  const finalChainWinnerIds = useMemo(() => {
    const ids = new Set<string>();
    const nums = new Set<number>();
    for (const w of winnerResults) {
      ids.add(w.gameCartelaId);
      nums.add(w.cartelaNumber);
    }
    return { ids, nums };
  }, [winnerResults]);

  const earlierChainOnlyWinners = useMemo(() => {
    const ids = new Set<string>();
    const nums = new Set<number>();
    if (!isReviewPhase || !isChainGame) return { ids, nums };
    const finalIds = new Set(finalChainWinnerIds.ids);
    const finalNums = new Set(finalChainWinnerIds.nums);
    const addFinal = (roundIndex: number, winners?: ReadonlyArray<{ gameCartelaId?: string | null; cartelaNumber: number }>) => {
      if (roundIndex < finalRoundIndex || !winners) return;
      for (const w of winners) {
        if (w.gameCartelaId) finalIds.add(w.gameCartelaId);
        finalNums.add(w.cartelaNumber);
      }
    };
    const addEarlier = (roundIndex: number, winners?: ReadonlyArray<{ gameCartelaId?: string | null; cartelaNumber: number }>) => {
      if (roundIndex >= finalRoundIndex || !winners) return;
      for (const w of winners) {
        if (w.gameCartelaId && !finalIds.has(w.gameCartelaId)) ids.add(w.gameCartelaId);
        if (!finalNums.has(w.cartelaNumber)) nums.add(w.cartelaNumber);
      }
    };
    for (const r of session.roundResults ?? []) addFinal(r.roundIndex, r.winners);
    for (const r of chainPlan ?? []) addFinal(r.roundIndex, r.winners);
    for (const r of chainWinners?.rounds ?? []) addFinal(r.roundIndex, r.winnerResults);
    for (const r of session.roundResults ?? []) addEarlier(r.roundIndex, r.winners);
    for (const r of chainPlan ?? []) addEarlier(r.roundIndex, r.winners);
    for (const r of chainWinners?.rounds ?? []) addEarlier(r.roundIndex, r.winnerResults);
    return { ids, nums };
  }, [isReviewPhase, isChainGame, finalRoundIndex, finalChainWinnerIds, session.roundResults, chainPlan, chainWinners]);

  const isStaleChainCartelaWinner = useCallback(
    (cartelaId: string, cartelaNumber: number) => {
      if (!isReviewPhase || !isChainGame) return false;
      if (session.status === "NO_WINNER") return true;
      if (winnerResults.length > 0) {
        return !finalChainWinnerIds.ids.has(cartelaId) && !finalChainWinnerIds.nums.has(cartelaNumber);
      }
      return earlierChainOnlyWinners.ids.has(cartelaId) || earlierChainOnlyWinners.nums.has(cartelaNumber);
    },
    [isReviewPhase, isChainGame, session.status, winnerResults.length, finalChainWinnerIds, earlierChainOnlyWinners],
  );

  const displayArenaEntries = useMemo(() => {
    if (!isReviewPhase || !isChainGame) return arenaEntries;
    return arenaEntries.map((entry) => {
      if (
        entry.cartela.status === "WINNER" &&
        isStaleChainCartelaWinner(entry.cartela.id, entry.cartela.cartelaNumber)
      ) {
        return { ...entry, cartela: { ...entry.cartela, status: "REGISTERED" as const } };
      }
      return entry;
    });
  }, [arenaEntries, isReviewPhase, isChainGame, isStaleChainCartelaWinner]);

  const claimSummary = useMemo<StripClaimSummary>(() => {
    const checkingNumbers: number[] = [];
    const winnerSet = new Set<number>();
    const blockedNumbers: number[] = [];
    for (const c of myCartelas) {
      const cs = claims.get(c.id);
      if (cs?.phase === "submitting" || cs?.phase === "checking") checkingNumbers.push(c.cartelaNumber);
      else if (cs?.phase === "valid" || (c.status === "WINNER" && !isStaleChainCartelaWinner(c.id, c.cartelaNumber)))
        winnerSet.add(c.cartelaNumber);
      else if (cs?.phase === "invalid" || (c.status === "BLOCKED" && (!isReviewPhase || c.blockReason)))
        blockedNumbers.push(c.cartelaNumber);
    }
    if (isInterRoundPause) {
      for (const w of interRoundResults) winnerSet.add(w.cartelaNumber);
      for (const w of finishedRoundWinners?.winners ?? []) winnerSet.add(w.cartelaNumber);
    } else if (phase === "winnerWindow" || isReviewPhase) {
      for (const w of winnerResults) winnerSet.add(w.cartelaNumber);
    }
    return {
      checkingNumbers,
      winnerNumbers: [...winnerSet],
      blockedNumbers,
      externalCheckingNumber:
        liveState.checking && !liveState.checking.isMine ? (liveState.checking.cartelaNumber ?? null) : null,
    };
  }, [
    myCartelas,
    claims,
    liveState.checking,
    isReviewPhase,
    isStaleChainCartelaWinner,
    isInterRoundPause,
    phase,
    interRoundResults,
    finishedRoundWinners,
    winnerResults,
  ]);

  const { data: myNextRegCartelas = [] } = useMyCartelas(nextRegistration?.id);
  const myNextRegCount = useMemo(
    () =>
      nextRegistration
        ? myNextRegCartelas.filter(
            (c) => c.sessionId === nextRegistration.id && c.status !== "CANCELLED",
          ).length
        : 0,
    [myNextRegCartelas, nextRegistration],
  );

  if (phase === "noActiveGame") {
    return (
      <div className="space-y-2.5">
        {!isDeepLinkedSession && <BigGameAnnouncementBanner />}
        <ArenaIdleView queue={operations?.queue ?? []} />
      </div>
    );
  }

  const lastBall = liveState.calledBalls[liveState.calledBalls.length - 1] ?? null;
  const isPlaying = session.status === "PLAYING" || session.status === "CHECKING";
  const noWinnerGraceSeconds = secondsUntilIso(session.noWinnerGraceEndsAt, nowMs);

  const nextRuleKey = nextRegistration
    ? (nextRegistration.gameRule?.key ?? nextRegistration.ruleType ?? "ONE_LINE")
    : "ONE_LINE";
  const nextRuleName = nextRegistration
    ? getLocalizedRuleName(nextRuleKey, locale, nextRegistration.gameRule?.name)
    : "";
  const canJoinInPlayManual =
    session.operationMode === "MANUAL" && session.status === "PLAYING" && !isChainPause;

  return (
    <div className="space-y-2 pb-2">
      {!isDeepLinkedSession && phase === "registrationOpen" && <BigGameAnnouncementBanner />}
      {!isOverrideHost && phase !== "registrationOpen" && !showMissedRoundSplit && !shouldAutoHandoffMissedRound && (
        <BigGameLivePromptBanner currentSession={session} operations={operations} />
      )}

      {(showMissedRoundSplit || shouldAutoHandoffMissedRound) && nextRegistration ? (
        <>
          <RegistrationOpenCluster
            session={nextRegistration}
            ruleKey={nextRuleKey}
            ruleName={nextRuleName}
            myRegisteredCount={myNextRegCount}
            totalRegisteredCount={Math.max(
              nextRegState?.registeredCartelasCount ?? 0,
              nextRegistration.registeredCartelasCount ?? 0,
            )}
            deferCountdown
          />
          {shouldAutoHandoffMissedRound ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-live-cluster-border bg-live-cluster px-3 py-2 text-xs font-bold text-muted-foreground">
              <Hourglass className="h-3.5 w-3.5 animate-spin" />
              <span>{t("openingNextRound")}</span>
            </div>
          ) : (
            <>
              <MissedLiveGamePreview
                liveGame={session}
                phase={phase}
                calledBalls={liveState.calledBalls}
                isSpectatingFull={false}
                onToggleSpectate={() => setSpectateOverride(true)}
              />
              <MissedRoundFlowCard liveGameName={ruleName} nextGameName={nextRuleName} />
            </>
          )}
          <ArenaRegistrationPanel session={nextRegistration} wallet={wallet} inMissedOverlap />
        </>
      ) : phase === "registrationOpen" ? (
        <>
          <RegistrationOpenCluster
            session={session}
            ruleKey={rule}
            ruleName={ruleName}
            myRegisteredCount={myCartelas.length}
            totalRegisteredCount={Math.max(
              activeRegState?.registeredCartelasCount ?? 0,
              session.registeredCartelasCount ?? 0,
            )}
            deferCountdown={blockingLiveGameExists}
          />
          <ArenaRegistrationPanel session={session} wallet={wallet} />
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

          {/* Collapsed by default during Live Play to maximize 2-column cartela room */}
          <CollapsibleLiveTopSection
            session={session}
            ruleKey={rule}
            ruleName={ruleName}
            myRegisteredCount={myCartelas.length}
            totalRegisteredCount={activeRegState?.registeredCartelasCount ?? session.registeredCartelasCount}
            expanded={gameInfoExpanded}
            lastFinishedChainRound={
              // Mobile winners bar: the finished round's chip belongs to its pause only.
              isInterRoundPause &&
              lastFinishedChainRound &&
              (lastFinishedChainRound.finishedRoundIndex ?? finishedRound) === finishedRound
                ? lastFinishedChainRound
                : null
            }
            onViewRound={openBoards}
          />

          {phase === "preparingGame" && (
            <PhaseBanner tone="warn" pulse icon={<Hourglass className="h-4 w-4" />} title={t("preparingTitle")} body={t("preparingBody")} />
          )}
          {phase === "liveWaitingFirstBall" && (
            <PhaseBanner tone="warn" icon={<Radio className="h-4 w-4" />} title={t("firstBallTitle")} body={t("firstBallBody")} />
          )}
          {(phase === "winnerWindow" || phase === "interRoundPause") && (
            <WinnerWindowBanner
              endsAt={phase === "interRoundPause" ? session.roundPausedUntil : winnerWindowEndsAt}
              isChainPause={phase === "interRoundPause"}
              winners={
                phase === "interRoundPause"
                  ? (finishedRoundWinners?.winners ??
                      interRoundResults.map((r) => ({
                        cartelaId: r.gameCartelaId,
                        cartelaNumber: r.cartelaNumber,
                        amount: r.amount,
                      })))
                  : winnerResults.map((r) => ({
                      cartelaId: r.gameCartelaId,
                      cartelaNumber: r.cartelaNumber,
                      amount: r.amount,
                    }))
              }
              onView={
                phase === "interRoundPause"
                  ? () =>
                      interRoundResults.length > 0
                        ? setBoards({ round: null, cartelaNumber: null, interRound: true, autoCloseAt: null })
                        : openBoards(finishedRound)
                  : winnerResults.length > 0
                    ? () => openBoards(null, null)
                    : undefined
              }
              onWinnerTapped={
                phase === "interRoundPause"
                  ? (cartelaNumber) =>
                      interRoundResults.length > 0
                        ? setBoards({ round: null, cartelaNumber, interRound: true, autoCloseAt: null })
                        : openBoards(finishedRound, cartelaNumber)
                  : winnerResults.length > 0
                    ? (cartelaNumber) => openBoards(null, cartelaNumber)
                    : undefined
              }
            />
          )}
          {isPlaying && noWinnerGraceSeconds > 0 && phase !== "winnerWindow" && (
            <PhaseBanner
              tone="warn"
              pulse
              icon={<Hourglass className="h-4 w-4" />}
              title={t("finalClaimTitle", { seconds: noWinnerGraceSeconds })}
              body={t("finalClaimBody")}
            />
          )}
          {phase === "review" && (
            <RoundFinishedBanner
              results={winnerResults}
              noWinner={session.status === "NO_WINNER"}
              onOpenBoards={
                winnerResults.length > 0 || isChainGame || session.isBigGame
                  ? (cartelaNumber) => openBoards(null, cartelaNumber ?? null)
                  : undefined
              }
              nextGameLabel={nextGameLabel}
              onContinue={handleContinue}
              continueLabel={continueLabel}
              chainRoundResults={chainRecapRounds}
              chainRoundCount={isChainGame ? (session.roundCount ?? chainPlan?.length) : undefined}
              isChainGame={isChainGame}
              myChainTotal={myChainTotal}
              allRoundGroups={chainAllRoundsLoading ? [] : chainFinalView.groups}
              allRoundsLoading={
                chainAllRoundsLoading ||
                chainFinalView.awaitingFinal ||
                (Boolean(session.isBigGame) && bigGameWinnersLoading && terminalAllRoundGroups.length === 0)
              }
              allRoundsFailed={Boolean(
                (isChainGame &&
                  (chainWinnersFailed ||
                    (winnerResultsFailed && winnerResults.length === 0) ||
                    chainFinalView.finalMissing ||
                    (!chainAllRoundsLoading && !chainExpectedFinalReady && terminalAllRoundGroups.length === 0))) ||
                  (session.isBigGame && bigGameWinnersFailed),
              )}
              onRetryAllRounds={retryAllRounds}
              onOpenRoundCard={(roundIndex, cartelaNumber) => openBoards(roundIndex, cartelaNumber ?? null)}
            />
          )}
          {(phase === "cancelled" || phase === "noPlayersJoined") && (
            <PhaseBanner
              tone="danger"
              icon={<XCircle className="h-4 w-4" />}
              title={phase === "noPlayersJoined" ? t("noPlayersTitle") : t("cancelledTitle")}
              body={`${t("refundedBody")} · ${nextGameLabel}`}
              action={
                handleContinue ? (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      handleContinue();
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[11px] font-black text-white active:scale-95"
                  >
                    {continueLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
            />
          )}

          {BALL_PHASES.has(phase) && (
            <CalledBallStrip
              balls={liveState.calledBalls}
              calledNumbersSet={liveState.calledNumbersSet}
              nextAutoCallAt={isPlaying ? session.nextAutoCallAt : null}
              isPaused={isPlaying && (liveState.checking != null || !session.nextAutoCallAt) && calledCount > 0}
              isSyncing={liveState.isSyncing}
              onResync={handleStripResync}
              gameInfoExpanded={gameInfoExpanded}
              onToggleGameInfo={handleToggleGameInfo}
              claimSummary={claimSummary}
              onWinnerCartelaTapped={
                (isInterRoundPause && (interRoundResults.length > 0 || isChainGame)) ||
                (isReviewPhase && (winnerResults.length > 0 || isChainGame || Boolean(session.isBigGame)))
                  ? (cartelaNumber) =>
                      isInterRoundPause && interRoundResults.length > 0
                        ? setBoards({ round: null, cartelaNumber, interRound: true, autoCloseAt: null })
                        : openBoards(null, cartelaNumber)
                  : undefined
              }
            />
          )}

          {canJoinInPlayManual && (
            <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-card p-2.5">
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
                  {myCartelas.length > 0 ? t("addMoreCartelas") : t("joinThisRound")}
                </span>
                {manualAddOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {manualAddOpen && <ArenaRegistrationPanel session={session} wallet={wallet} inPlayMode />}
            </div>
          )}

          {myCartelas.length === 0 && BALL_PHASES.has(phase) && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-foreground">{t("spectatingTitle")}</p>
                <p className="truncate text-[10px] text-muted-foreground">{t("spectatingBody")}</p>
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    openAuthModal("login");
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-xl bg-[#F5C542] px-2.5 py-1.5 text-[10px] font-black text-[#2B0A57]"
                >
                  <LogIn className="h-3 w-3" />
                  {t("signIn")}
                </button>
              )}
            </div>
          )}

          <ArenaCartelaList
            entries={displayArenaEntries}
            calledOnCardKeys={calledOnCardKeys}
            lastCalledNumber={lastBall?.number ?? null}
            claims={claims}
            claimsOpen={claimsOpen}
            reviewMode={phase === "review"}
            onToggleMark={toggleMark}
            onClaim={handleClaim}
          />
        </>
      )}

      {visibleBoards && (
        <WinnerDialog
          results={
            visibleBoards.interRound
              ? interRoundResults
              : phase === "review"
                ? (terminalModalResults.length > 0 ? terminalModalResults : winnerResults)
                : phase === "winnerWindow"
                  ? winnerResults
                  : []
          }
          sessionId={sessionId}
          slotId={session.slotId}
          isChainGame={isChainGame}
          isBigGame={session.isBigGame}
          isTerminal={isReviewPhase}
          initialRound={visibleBoards.round}
          initialCartelaNumber={visibleBoards.cartelaNumber}
          title={
            visibleBoards.interRound
              ? t("roundWinnersTitle", { round: finishedRound })
              : phase === "review" && isChainGame && visibleBoards.round == null
                ? t("roundWinnersTitle", { round: finalRoundIndex })
                : undefined
          }
          subtitle={
            visibleBoards.interRound
              ? t("roundOf", { index: finishedRound, count: Math.max(finishedRound, session.roundCount ?? 1) })
              : phase === "review" && isChainGame && visibleBoards.round == null
                ? t("roundOf", { index: finalRoundIndex, count: Math.max(finalRoundIndex, session.roundCount ?? 1) })
                : undefined
          }
          pendingNumbers={
            visibleBoards.interRound
              ? interRound.missingNumbers
              : phase === "review"
                ? terminalMissingNumbers
                : []
          }
          isLoadingResults={isLoadingResults || isFetchingResults}
          onRetryResults={refetchWinners}
          autoCloseAt={visibleBoards.autoCloseAt}
          onUserInteract={clearBoardsAutoClose}
          ruleKey={
            visibleBoards.interRound
              ? (finishedRoundPlan?.gameRule?.key ?? finishedRoundPlan?.gameRuleKey ?? null)
              : rule
          }
          calledBalls={liveState.calledBalls}
          sessionRoundResults={session.roundResults}
          activeRoundIndex={
            isChainGame
              ? isInterRoundPause
                ? finishedRound
                : phase === "review"
                  ? finalRoundIndex
                  : null
              : null
          }
          roundCount={session.roundCount}
          onClose={() => setBoards(null)}
        />
      )}
    </div>
  );
}

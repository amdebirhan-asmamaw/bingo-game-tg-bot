"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Flame } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { useMyCartelas } from "@/features/cartelas";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { useFeatureSettingsQuery } from "@/features/settings";
import { claimsApi, ClaimButton } from "@/features/claims";
import { useAuth } from "@/features/auth/use-auth";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import {
  disableClosingConfirmation,
  enableClosingConfirmation,
  useTelegramBackButton,
} from "@/lib/telegram/telegram-sdk";
import { CURRENCY } from "@/lib/utils/money.util";
import { useCurrentOperations } from "../games.queries";
import { type GameRuleType } from "../cartela-pattern-evaluator";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { initialLiveState, liveGameReducer, serverClock } from "../live-state-engine";
import { resolveLivePresentationPhase } from "../live-presentation-phase";
import { useArenaSocketSync, type ArenaWinnerInfo } from "../hooks/use-arena-socket-sync";
import { useArenaMarks } from "../hooks/use-arena-marks";
import { CalledBallStrip } from "./called-ball-strip";
import { CollapsibleLiveHeader } from "./collapsible-live-header";
import { ChainRoundLadder } from "./chain-round-ladder";
import { WinnerWindowBanner } from "./winner-window-banner";
import { ArenaCartelaList } from "./arena/arena-cartela-list";
import { ArenaIdleView } from "./arena/arena-idle-view";
import { ArenaRegistrationPanel } from "./arena/arena-registration-panel";

// Overlays are opened on demand: load their code (and canvas-confetti) only when shown.
const CallerBoardModal = dynamic(
  () => import("./caller-board-modal").then((m) => m.CallerBoardModal),
  { ssr: false },
);
const WinnerDialog = dynamic(() => import("./winner-dialog").then((m) => m.WinnerDialog), {
  ssr: false,
});

interface LiveArenaViewProps {
  sessionIdProp?: string;
  showBackButton?: boolean;
}

const LIVE_BALL_PHASES = new Set(["liveWaitingFirstBall", "liveCalling", "winnerWindow", "checking"]);

export function LiveArenaView({ sessionIdProp, showBackButton = false }: LiveArenaViewProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations();
  const { data: operations } = useCurrentOperations();
  const { user } = useAuth();
  const { data: featureSettings } = useFeatureSettingsQuery();
  const { data: userWallet } = useWalletQuery();

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const [winnerInfo, setWinnerInfo] = useState<ArenaWinnerInfo>({ isOpen: false });
  const autoClaimedKeysRef = useRef<Set<string>>(new Set());

  const activeSession =
    (sessionIdProp && operations?.liveGame?.id === sessionIdProp ? operations.liveGame : null) ||
    (sessionIdProp && operations?.registrationOpenGame?.id === sessionIdProp
      ? operations.registrationOpenGame
      : null) ||
    operations?.liveGame ||
    operations?.checkingGame ||
    operations?.registrationOpenGame ||
    null;

  const sessionId = sessionIdProp || activeSession?.id;
  const activeRule: GameRuleType = activeSession?.gameRule?.key || activeSession?.ruleType || "ONE_LINE";
  const localizedRuleName = getLocalizedRuleName(activeRule, locale, activeSession?.gameRule?.name);

  const { data: myCartelas = [] } = useMyCartelas(sessionId);

  const autoMarkEnabled = Boolean(
    (featureSettings?.autoMarkGranted ?? user?.autoMarkGranted) &&
      (featureSettings?.autoMarkEnabled ?? user?.autoMarkEnabled),
  );
  const autoBingoEnabled = Boolean(
    (featureSettings?.autoBingoGranted ?? user?.autoBingoGranted) &&
      (featureSettings?.autoBingoEnabled ?? user?.autoBingoEnabled),
  );

  const { evaluations, cellsById, toggleMark, resetMarks } = useArenaMarks(
    myCartelas,
    liveState.calledNumbersSet,
    activeRule,
    autoMarkEnabled,
  );

  useArenaSocketSync({
    sessionId,
    status: activeSession?.status,
    prizePool: activeSession?.prizePool,
    highestOrder: liveState.highestOrder,
    syncGapDetected: liveState.syncGapDetected,
    dispatch,
    onWinner: setWinnerInfo,
  });

  // Reset per-session state when the round changes.
  const lastSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (sessionId && lastSessionIdRef.current && lastSessionIdRef.current !== sessionId) {
      resetMarks();
      dispatch({ type: "RESET_SESSION" });
      autoClaimedKeysRef.current.clear();
      setWinnerInfo({ isOpen: false });
    }
    lastSessionIdRef.current = sessionId || null;
  }, [sessionId, resetMarks]);

  useTelegramBackButton(() => {
    router.replace("/");
  }, showBackButton);

  useEffect(() => {
    if (activeSession?.updatedAt) serverClock.syncWithServer(activeSession.updatedAt);
  }, [activeSession?.updatedAt]);

  const playedStartRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeSession?.status === "PLAYING" && playedStartRef.current !== activeSession.id) {
      playedStartRef.current = activeSession.id;
      void soundEffects.playSound("game_start");
    }
  }, [activeSession?.status, activeSession?.id]);

  useEffect(() => {
    if (activeSession?.status === "PLAYING" || activeSession?.status === "WINNER_WINDOW") {
      enableClosingConfirmation();
    } else {
      disableClosingConfirmation();
    }
    return () => disableClosingConfirmation();
  }, [activeSession?.status]);

  const phase = resolveLivePresentationPhase({
    game: activeSession,
    calledNumbersCount: liveState.calledBalls.length,
  });

  const readyCartela = useMemo(
    () => evaluations.find((item) => item.evalResult.isClaimReady)?.cartela ?? null,
    [evaluations],
  );
  const oneAwayCount = useMemo(
    () => evaluations.filter((item) => item.evalResult.isOneAway).length,
    [evaluations],
  );

  // Auto-Bingo when granted + enabled + claim-ready during a live round.
  useEffect(() => {
    if (!autoBingoEnabled || !readyCartela || !sessionId) return;
    if (phase !== "liveCalling" && phase !== "winnerWindow") return;

    const dedupeKey = `${sessionId}:${readyCartela.id}:${activeSession?.roundIndex ?? 1}`;
    if (autoClaimedKeysRef.current.has(dedupeKey)) return;
    autoClaimedKeysRef.current.add(dedupeKey);

    const claimAttemptId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `auto-${Date.now()}`;

    void claimsApi
      .claimBingo({
        sessionId,
        gameCartelaId: readyCartela.id,
        claimAttemptId,
        clientTapAt: new Date().toISOString(),
        claimSource: "AUTO",
      })
      .then((res) => {
        if (res.status === "VALID" || res.status === "CHECKING") {
          void soundEffects.playSound("bingo_valid");
          const autoOkMsg = "Auto-Bingo claim submitted!";
          toast.success(autoOkMsg);
        }
      })
      .catch(() => {
        autoClaimedKeysRef.current.delete(dedupeKey);
      });
  }, [autoBingoEnabled, readyCartela, sessionId, phase, activeSession?.roundIndex]);

  const openBoard = useCallback(() => setIsBoardOpen(true), []);
  const closeWinner = useCallback(() => {
    setWinnerInfo({ isOpen: false });
    resetMarks();
  }, [resetMarks]);

  if (phase === "noActiveGame" || !activeSession) {
    return <ArenaIdleView nextSlots={operations?.nextSlots} />;
  }

  return (
    <div className="space-y-3.5 pb-4">
      <CollapsibleLiveHeader
        gameNumber={activeSession.gameNumber ?? "Live"}
        roundNumber={activeSession.roundIndex ?? activeSession.roundNumber ?? 1}
        status={phase}
        prizePool={activeSession.prizePool ?? 0}
        ruleType={localizedRuleName}
        calledBalls={liveState.calledBalls}
        onOpenCallerBoard={openBoard}
      />

      {operations?.bigGame && operations.bigGame.id !== activeSession.id && (
        <Link
          href="/play/big-game"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between rounded-2xl border border-amber-500/35 bg-gradient-to-r from-purple-900/20 to-amber-500/15 px-3.5 py-2.5 text-xs"
        >
          <span className="font-black text-foreground">🏆 {t("bigGame")} Live</span>
          <span className="font-bold tabular-nums text-amber-500">
            {operations.bigGame.prizePool.toLocaleString()} {CURRENCY} →
          </span>
        </Link>
      )}

      <ChainRoundLadder session={activeSession} />

      {(phase === "winnerWindow" || phase === "interRoundPause") && (
        <WinnerWindowBanner
          winnerWindowEndsAt={liveState.winnerWindowEndsAt || activeSession.winnerWindowEndsAt}
          isChainPause={phase === "interRoundPause"}
          roundPausedUntil={activeSession.roundPausedUntil}
        />
      )}

      {phase === "preparingGame" && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-center">
          <p className="text-xs font-black text-amber-600 dark:text-amber-300">
            Registration Closed — Preparing First Ball...
          </p>
        </div>
      )}

      {(liveState.isChecking || phase === "checking") && (
        <div className="flex animate-pulse items-center justify-center gap-2 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-4 py-3 text-center">
          <span className="h-2 w-2 animate-ping rounded-full bg-amber-500" />
          <p className="text-xs font-black text-amber-500">
            Verifying BINGO claim by {liveState.checkingClaimant || "a player"}... Number calls paused.
          </p>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-1 rounded-2xl border border-purple-500/40 bg-purple-500/10 px-4 py-3 text-center">
          <p className="text-xs font-black text-purple-700 dark:text-purple-300">Game Round Finished</p>
          <p className="text-[10px] text-muted-foreground">
            Waiting for next game to begin... Next round queues automatically.
          </p>
        </div>
      )}

      {phase === "registrationOpen" && sessionId && (
        <ArenaRegistrationPanel sessionId={sessionId} session={activeSession} wallet={userWallet} />
      )}

      {LIVE_BALL_PHASES.has(phase) && (
        <CalledBallStrip balls={liveState.calledBalls} onOpenBoard={openBoard} />
      )}

      {oneAwayCount > 0 && !readyCartela && (
        <div className="flex animate-pulse items-center justify-between rounded-2xl border border-rose-500/70 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-500">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4" />
            <span>
              {oneAwayCount === 1
                ? "1 Card is 1 Away from BINGO!"
                : `${oneAwayCount} Cards are 1 Away from BINGO!`}
            </span>
          </div>
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
            1-AWAY
          </span>
        </div>
      )}

      {sessionId && myCartelas.length > 0 && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={readyCartela?.id}
          isEligible={Boolean(readyCartela)}
          disabled={phase === "registrationOpen" || phase === "preparingGame"}
        />
      )}

      <ArenaCartelaList
        entries={evaluations}
        cellsById={cellsById}
        calledNumbers={liveState.calledNumbersSet}
        onToggleMark={toggleMark}
      />

      {isBoardOpen && (
        <CallerBoardModal
          isOpen={isBoardOpen}
          onClose={() => setIsBoardOpen(false)}
          calledNumbersSet={liveState.calledNumbersSet}
        />
      )}

      {winnerInfo.isOpen && (
        <WinnerDialog
          isOpen={winnerInfo.isOpen}
          onClose={closeWinner}
          winnerName={winnerInfo.name}
          prizeAmount={winnerInfo.prize}
          cartelaNumber={winnerInfo.cartelaNumber}
          matrix={winnerInfo.matrix}
          winningIndices={winnerInfo.winningIndices}
          pauseEndsAt={
            activeSession.roundPausedUntil ||
            liveState.winnerWindowEndsAt ||
            activeSession.winnerWindowEndsAt ||
            null
          }
        />
      )}
    </div>
  );
}

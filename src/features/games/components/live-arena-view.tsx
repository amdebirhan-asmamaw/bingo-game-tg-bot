"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Flame, LogIn, Sparkles, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { useMyCartelas } from "@/features/cartelas";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { useFeatureSettingsQuery } from "@/features/settings";
import { claimsApi, ClaimButton } from "@/features/claims";
import { useAuth } from "@/features/auth/use-auth";
import { soundEffects } from "@/lib/audio/sound-effects";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { haptics } from "@/lib/telegram/haptics";
import {
  disableClosingConfirmation,
  enableClosingConfirmation,
  useTelegramBackButton,
} from "@/lib/telegram/telegram-sdk";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import {
  useAppDisplayConfigQuery,
  useCurrentOperations,
  useGameSession,
  useGameTimeConfigQuery,
} from "../games.queries";
import { type GameRuleType } from "../cartela-pattern-evaluator";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { initialLiveState, liveGameReducer } from "../live-state-engine";
import { resolveLivePresentationPhase } from "../live-presentation-phase";
import { useArenaSocketSync, type ArenaWinnerInfo } from "../hooks/use-arena-socket-sync";
import { useArenaMarks } from "../hooks/use-arena-marks";
import { useScreenWakeLock } from "../hooks/use-screen-wake-lock";
import { CalledBallStrip } from "./called-ball-strip";
import { CollapsibleLiveHeader } from "./collapsible-live-header";
import { ChainRoundLadder } from "./chain-round-ladder";
import { WinnerWindowBanner } from "./winner-window-banner";
import { GameRuleDetailModal } from "./rule-detail-modal";
import { ArenaCartelaList } from "./arena/arena-cartela-list";
import { ArenaIdleView } from "./arena/arena-idle-view";
import { ArenaRegistrationPanel } from "./arena/arena-registration-panel";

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
  hideBigGameBanner?: boolean;
}

const LIVE_BALL_PHASES = new Set(["liveWaitingFirstBall", "liveCalling", "winnerWindow", "checking"]);

export function LiveArenaView({
  sessionIdProp,
  showBackButton = false,
  hideBigGameBanner = false,
}: LiveArenaViewProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations();
  const isSocketConnected = useSocketConnected();
  const { data: operations } = useCurrentOperations();
  const { data: timeConfig } = useGameTimeConfigQuery();
  const { data: displayConfig } = useAppDisplayConfigQuery();
  const { data: directSession } = useGameSession(sessionIdProp, Boolean(sessionIdProp));
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { data: featureSettings } = useFeatureSettingsQuery();
  const { data: userWallet } = useWalletQuery();

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [dismissedBigBannerId, setDismissedBigBannerId] = useState<string | null>(null);
  const [winnerInfo, setWinnerInfo] = useState<ArenaWinnerInfo>({ isOpen: false, winners: [] });
  const autoClaimedKeysRef = useRef<Set<string>>(new Set());

  // Resolve active session: prioritize explicit `sessionIdProp` (directSession or matching operations slot)
  const activeSession = useMemo(() => {
    if (sessionIdProp) {
      if (directSession && directSession.id === sessionIdProp) return directSession;
      const candidates = [
        operations?.liveGame,
        operations?.checkingGame,
        operations?.registrationOpenGame,
        operations?.bigGameLiveElsewhere,
        operations?.bigGameNextRegistration,
      ];
      const matched = candidates.find((s) => s?.id === sessionIdProp);
      if (matched) return matched;
      if (directSession) return directSession;
    }
    return (
      operations?.liveGame ||
      operations?.checkingGame ||
      operations?.registrationOpenGame ||
      null
    );
  }, [sessionIdProp, directSession, operations]);

  const sessionId = sessionIdProp || activeSession?.id;
  const activeRule: GameRuleType =
    activeSession?.gameRule?.key || activeSession?.ruleType || "ONE_LINE";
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
    sessionId,
    user?.id,
  );

  const { syncSnapshot } = useArenaSocketSync({
    sessionId,
    currentUserId: user?.id,
    status: activeSession?.status,
    prizePool: activeSession?.prizePool,
    highestOrder: liveState.highestOrder,
    syncGapDetected: liveState.syncGapDetected,
    winnerWindowFallbackSeconds: timeConfig?.winnerWindowSeconds ?? 10,
    dispatch,
    onWinner: setWinnerInfo,
  });

  // Reset per-session state ONLY when the session itself changes (preserves marks across Chain rounds!)
  const lastSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (sessionId && lastSessionIdRef.current && lastSessionIdRef.current !== sessionId) {
      resetMarks();
      dispatch({ type: "RESET_SESSION" });
      autoClaimedKeysRef.current.clear();
      setWinnerInfo({ isOpen: false, winners: [] });
    }
    lastSessionIdRef.current = sessionId || null;
  }, [sessionId, resetMarks]);

  useTelegramBackButton(() => {
    router.replace("/play");
  }, showBackButton);

  useEffect(() => {
    if (activeSession?.status === "PLAYING" && activeSession.id) {
      void soundEffects.playSound("game_start", { dedupeKey: `start:${activeSession.id}` });
    }
  }, [activeSession?.status, activeSession?.id]);

  const isActiveLiveRound =
    activeSession?.status === "PLAYING" ||
    activeSession?.status === "WINNER_WINDOW" ||
    activeSession?.status === "CHECKING";

  // Keep screen awake & enable Telegram closing confirmation during live rounds
  useScreenWakeLock(isActiveLiveRound);

  useEffect(() => {
    if (isActiveLiveRound) {
      enableClosingConfirmation();
    } else {
      disableClosingConfirmation();
    }
    return () => disableClosingConfirmation();
  }, [isActiveLiveRound]);

  const effectiveSession = useMemo(() => {
    if (!activeSession) return null;
    if (liveState.status === "CANCELLED" && activeSession.status !== "CANCELLED") {
      return {
        ...activeSession,
        status: "CANCELLED" as const,
        cancelledReason: liveState.cancelledReason ?? activeSession.cancelledReason,
      };
    }
    return {
      ...activeSession,
      roundPausedUntil: liveState.roundPausedUntil ?? activeSession.roundPausedUntil,
    };
  }, [activeSession, liveState.status, liveState.cancelledReason, liveState.roundPausedUntil]);

  const phase = resolveLivePresentationPhase({
    game: effectiveSession,
    calledNumbersCount: liveState.calledBalls.length,
  });

  // Eligible manual-claim cartela (filters out BLOCKED and WINNER cards!)
  const readyCartela = useMemo(
    () =>
      evaluations.find(
        (item) =>
          item.cartela.status === "REGISTERED" &&
          !liveState.blockedCartelas[item.cartela.id] &&
          item.evalResult.isClaimReady,
      )?.cartela ?? null,
    [evaluations, liveState.blockedCartelas],
  );

  // Authoritative Auto-Bingo queue (STRICTLY evaluated against `calledNumbers`, never manual marks!)
  const authoritativeReadyCartelas = useMemo(
    () =>
      evaluations
        .filter(
          (item) =>
            item.cartela.status === "REGISTERED" &&
            !liveState.blockedCartelas[item.cartela.id] &&
            item.authoritativeEval.isClaimReady,
        )
        .map((item) => item.cartela),
    [evaluations, liveState.blockedCartelas],
  );

  const oneAwayCount = useMemo(
    () =>
      evaluations.filter(
        (item) =>
          item.cartela.status === "REGISTERED" &&
          !liveState.blockedCartelas[item.cartela.id] &&
          item.evalResult.isOneAway,
      ).length,
    [evaluations, liveState.blockedCartelas],
  );

  const canClaimInCurrentPhase =
    (phase === "liveCalling" || phase === "winnerWindow") &&
    (!effectiveSession?.isChainGame || liveState.chainBingoArmedAfterNewBall);

  // Auto-Bingo: strictly authoritative `calledNumbers`, automatic rules only, FIFO queue across cards
  useEffect(() => {
    if (!autoBingoEnabled || !sessionId || !canClaimInCurrentPhase) return;
    if (effectiveSession?.isAutomaticRule === false) return;
    if (authoritativeReadyCartelas.length === 0) return;

    const roundIdx = effectiveSession?.roundIndex ?? effectiveSession?.currentRound ?? 1;
    const pending = authoritativeReadyCartelas.filter(
      (c) => !autoClaimedKeysRef.current.has(`${sessionId}:${c.id}:${roundIdx}`),
    );
    if (pending.length === 0) return;

    let cancelled = false;
    void (async () => {
      for (const card of pending) {
        if (cancelled) break;
        const dedupeKey = `${sessionId}:${card.id}:${roundIdx}`;
        if (autoClaimedKeysRef.current.has(dedupeKey)) continue;
        autoClaimedKeysRef.current.add(dedupeKey);

        const claimAttemptId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `auto-${Date.now()}-${card.id.slice(-4)}`;

        try {
          const res = await claimsApi.submitAndResolveClaim({
            sessionId,
            gameCartelaId: card.id,
            claimAttemptId,
            clientTapAt: new Date().toISOString(),
            claimSource: "AUTO",
          });
          if (res.status === "VALID" || res.isWinner) {
            void soundEffects.playSound("bingo_valid", { dedupeKey: `auto-valid:${dedupeKey}` });
            toast.success(res.message || `Auto-Bingo verified for Card #${card.cartelaNumber}!`);
          } else if (res.status === "FAILED" && res.retryAllowed) {
            autoClaimedKeysRef.current.delete(dedupeKey);
          }
        } catch {
          autoClaimedKeysRef.current.delete(dedupeKey);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    autoBingoEnabled,
    authoritativeReadyCartelas,
    sessionId,
    canClaimInCurrentPhase,
    effectiveSession?.isAutomaticRule,
    effectiveSession?.roundIndex,
    effectiveSession?.currentRound,
  ]);

  const openBoard = useCallback(() => setIsBoardOpen(true), []);
  const closeWinner = useCallback(() => {
    setWinnerInfo({ isOpen: false, winners: [] });
  }, []);

  const showBigGamePromo = Boolean(displayConfig?.bigGamePromotionCardEnabled ?? true);
  const bigGameBannerSession =
    !hideBigGameBanner && showBigGamePromo
      ? operations?.bigGameLiveElsewhere || operations?.bigGameNextRegistration || null
      : null;

  // Next-round slot registration while watching an active live game without owned cartelas
  const nextRegistrableSlot = useMemo(() => {
    if (!LIVE_BALL_PHASES.has(phase) || myCartelas.length > 0) return null;
    return (operations?.nextSlots ?? []).find((s) => s.registrationOpen) ?? null;
  }, [phase, myCartelas.length, operations?.nextSlots]);

  if (phase === "noActiveGame" || !effectiveSession) {
    return (
      <ArenaIdleView
        nextSlots={operations?.nextSlots}
        showBigGamePromo={showBigGamePromo}
      />
    );
  }

  const nextAutoCallAt = liveState.nextAutoCallAt ?? effectiveSession.nextAutoCallAt;
  const noWinnerGraceEndsAt =
    liveState.noWinnerGraceEndsAt ?? effectiveSession.noWinnerGraceEndsAt;

  return (
    <div className="space-y-3.5 pb-4">
      <CollapsibleLiveHeader
        gameNumber={effectiveSession.gameNumber ?? "Live"}
        roundNumber={effectiveSession.roundIndex ?? effectiveSession.roundNumber ?? 1}
        status={phase}
        prizePool={effectiveSession.prizePool ?? 0}
        ruleType={localizedRuleName}
        calledBalls={liveState.calledBalls}
        onOpenCallerBoard={openBoard}
        onOpenRuleDetail={() => setIsRuleModalOpen(true)}
      />

      {bigGameBannerSession &&
        bigGameBannerSession.id !== effectiveSession.id &&
        dismissedBigBannerId !== bigGameBannerSession.id && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-purple-900/20 to-amber-500/15 px-3.5 py-2.5 text-xs">
            <Link
              href="/play/big-game"
              onClick={() => haptics.selection()}
              className="flex flex-1 items-center justify-between gap-2 min-w-0"
            >
              <span className="truncate font-black text-foreground">
                🏆 {t("bigGame")}{" "}
                {bigGameBannerSession.status === "PLAYING" ? "Live" : "Open"}
              </span>
              <span className="shrink-0 font-bold tabular-nums text-amber-500">
                {formatMoney(bigGameBannerSession.fixedPrizeAmount ?? bigGameBannerSession.prizePool)}{" "}
                {CURRENCY} →
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setDismissedBigBannerId(bigGameBannerSession.id)}
              className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
              aria-label="Dismiss banner"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

      <ChainRoundLadder session={effectiveSession} />

      {(phase === "winnerWindow" || phase === "interRoundPause") && (
        <WinnerWindowBanner
          winnerWindowEndsAt={liveState.winnerWindowEndsAt || effectiveSession.winnerWindowEndsAt}
          isChainPause={phase === "interRoundPause"}
          roundPausedUntil={effectiveSession.roundPausedUntil}
        />
      )}

      {phase === "preparingGame" && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-center">
          <p className="text-xs font-black text-amber-600 dark:text-amber-300">
            Registration Closed — Preparing First Ball...
          </p>
        </div>
      )}

      {(phase === "cancelled" || phase === "noPlayersJoined") && (
        <div className="space-y-1 rounded-2xl border border-border bg-card px-4 py-4 text-center">
          <p className="text-xs font-black text-foreground">
            {phase === "noPlayersJoined" ? "No Players Joined This Round" : "Round Cancelled"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {phase === "noPlayersJoined"
              ? "Waiting for the next scheduled round to open."
              : "Any paid cartela entries have been refunded to your wallet."}
          </p>
        </div>
      )}

      {(liveState.isChecking || phase === "checking") && (
        <div className="flex animate-pulse items-center justify-center gap-2 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-4 py-3 text-center">
          <span className="h-2 w-2 animate-ping rounded-full bg-amber-500" />
          <p className="text-xs font-black text-amber-500">
            Verifying BINGO claim for {liveState.checkingClaimant || "a player"}... Calls paused.
          </p>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-1 rounded-2xl border border-purple-500/40 bg-purple-500/10 px-4 py-3 text-center">
          <p className="text-xs font-black text-purple-700 dark:text-purple-300">
            Game Round Finished
          </p>
          <p className="text-[10px] text-muted-foreground">
            Waiting for next game to begin... Next round queues automatically.
          </p>
        </div>
      )}

      {phase === "registrationOpen" && sessionId && (
        <ArenaRegistrationPanel
          sessionId={sessionId}
          session={effectiveSession}
          wallet={userWallet}
        />
      )}

      {LIVE_BALL_PHASES.has(phase) && (
        <CalledBallStrip
          balls={liveState.calledBalls}
          onOpenBoard={openBoard}
          nextAutoCallAt={nextAutoCallAt}
          noWinnerGraceEndsAt={noWinnerGraceEndsAt}
          isChecking={liveState.isChecking || phase === "checking"}
          isSyncing={liveState.isSyncing}
          isConnected={isSocketConnected}
          onRefresh={() => void syncSnapshot()}
          winnerWindowEntries={liveState.winnerWindowEntries}
        />
      )}

      {/* Guest Spectator CTA during live round */}
      {LIVE_BALL_PHASES.has(phase) && !isAuthenticated && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-purple-500/35 bg-purple-500/10 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-black text-foreground">Watching Live Draw</p>
            <p className="text-[10px] text-muted-foreground">
              Sign in to register cartelas for the next round.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("guest_prompt")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-purple-700 px-3 py-2 text-[11px] font-black text-white dark:bg-amber-500 dark:text-slate-950"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>{t("signIn")}</span>
          </button>
        </div>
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

      {sessionId && myCartelas.length > 0 && canClaimInCurrentPhase && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={
            readyCartela?.id ??
            evaluations.find(
              (e) =>
                e.cartela.status === "REGISTERED" && !liveState.blockedCartelas[e.cartela.id],
            )?.cartela.id
          }
          cartelaNumber={readyCartela?.cartelaNumber}
          isEligible={Boolean(readyCartela)}
          allowManualOverride={effectiveSession.isAutomaticRule === false}
          disabled={!canClaimInCurrentPhase}
        />
      )}

      <ArenaCartelaList
        sessionId={sessionId}
        entries={evaluations}
        cellsById={cellsById}
        calledNumbers={liveState.calledNumbersSet}
        canClaimPhase={canClaimInCurrentPhase}
        allowManualClaimOverride={effectiveSession.isAutomaticRule === false}
        blockedCartelas={liveState.blockedCartelas}
        onToggleMark={toggleMark}
      />

      {/* Next-Round Registration while spectating a live round */}
      {nextRegistrableSlot && (
        <div className="space-y-3 rounded-3xl border border-amber-500/35 bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h3 className="text-xs font-black text-foreground">
                Register for Next Round: {nextRegistrableSlot.name || `Slot #${nextRegistrableSlot.slotNumber ?? ""}`}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-amber-500 tabular-nums">
              {formatMoney(nextRegistrableSlot.entryFee)} {CURRENCY}
            </span>
          </div>
          <ArenaRegistrationPanel
            sessionId={nextRegistrableSlot.latestSession?.id}
            slotId={nextRegistrableSlot.id}
            session={
              nextRegistrableSlot.latestSession ?? {
                id: nextRegistrableSlot.id,
                gameSlotId: nextRegistrableSlot.id,
                status: "READY",
                category: nextRegistrableSlot.category || "NORMAL",
                entryFee: nextRegistrableSlot.entryFee,
                prizePool: nextRegistrableSlot.fixedPrizeAmount ?? 0,
                fixedPrizeAmount: nextRegistrableSlot.fixedPrizeAmount,
                gameRule: nextRegistrableSlot.gameRule,
              }
            }
            wallet={userWallet}
          />
        </div>
      )}

      {isBoardOpen && (
        <CallerBoardModal
          isOpen={isBoardOpen}
          onClose={() => setIsBoardOpen(false)}
          calledNumbersSet={liveState.calledNumbersSet}
        />
      )}

      <GameRuleDetailModal
        isOpen={isRuleModalOpen}
        ruleKey={activeRule}
        fallbackName={effectiveSession.gameRule?.name}
        onClose={() => setIsRuleModalOpen(false)}
      />

      {winnerInfo.isOpen && winnerInfo.winners.length > 0 && (
        <WinnerDialog
          isOpen={winnerInfo.isOpen}
          onClose={closeWinner}
          winners={winnerInfo.winners}
          isChainRound={winnerInfo.isChainRound}
          roundIndex={winnerInfo.roundIndex}
          defaultDisplaySeconds={timeConfig?.finishedResultDisplaySeconds ?? 15}
          pauseEndsAt={
            winnerInfo.pauseEndsAt ||
            effectiveSession.roundPausedUntil ||
            liveState.winnerWindowEndsAt ||
            effectiveSession.winnerWindowEndsAt ||
            null
          }
        />
      )}
    </div>
  );
}

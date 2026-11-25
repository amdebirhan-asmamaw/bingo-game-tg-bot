"use client";

import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, ChevronUp, Hourglass, LogIn, PlusCircle, Radio, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/use-auth";
import { useMyCartelas } from "@/features/cartelas";
import { getClaimBlocker, releaseClaimStores, useAutoBingo, useBingoClaims } from "@/features/claims";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { haptics } from "@/lib/telegram/haptics";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { useWinnerResultsQuery } from "../games.queries";
import type { GameSession } from "../games.types";
import { useActiveSession } from "../hooks/use-active-session";
import { useArenaFeatureFlags, useArenaLifecycleEffects, useClaimFeedback } from "../hooks/use-arena-effects";
import { useArenaMarks } from "../hooks/use-arena-marks";
import { useArenaSocketSync } from "../hooks/use-arena-socket-sync";
import {
  isChainRoundPauseActive,
  resolveLivePresentationPhase,
  secondsUntilIso,
  shouldShowMissedRoundSplit,
} from "../live-presentation-phase";
import { initialLiveState, liveGameReducer } from "../live-state-engine";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import {
  ArenaCartelaList,
  persistArenaSortMode,
  readArenaSortMode,
} from "./arena/arena-cartela-list";
import { ArenaIdleView } from "./arena/arena-idle-view";
import { ArenaRegistrationPanel } from "./arena/arena-registration-panel";
import { MissedLiveGamePreview } from "./arena/missed-live-game-preview";
import { RoundFinishedBanner } from "./arena/round-finished-banner";
import { BigGameAnnouncementBanner } from "./big-game-announcement-banner";
import { BigGameLivePromptBanner } from "./big-game-live-prompt-banner";
import { CalledBallStrip, type ArenaSortMode, type StripClaimSummary } from "./called-ball-strip";
import { CollapsibleLiveTopSection } from "./top-bar/collapsible-live-top-section";
import { RegistrationOpenCluster } from "./top-bar/registration-open-cluster";
import { PhaseBanner } from "./ui/phase-banner";
import { WinnerWindowBanner } from "./winner-window-banner";

const WinnerDialog = dynamic(() => import("./winner-dialog").then((m) => m.WinnerDialog), { ssr: false });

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
  const { session, operations, nowMs, isLoading } = useActiveSession(sessionIdProp, sessionOverride);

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
  const ruleName = getLocalizedRuleName(rule, locale, session.gameRule?.name);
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
  const [sortMode, setSortMode] = useState<ArenaSortMode>(readArenaSortMode);
  const [boardsSheetOpen, setBoardsSheetOpen] = useState(false);

  const handleSortModeChange = useCallback((mode: ArenaSortMode) => {
    setSortMode(mode);
    persistArenaSortMode(mode);
  }, []);

  const isAutoCalling =
    (session.status === "PLAYING" || session.status === "CHECKING") && liveState.checking == null;

  const { resync } = useArenaSocketSync({
    sessionId,
    myCartelaIds,
    dispatch,
    nextAutoCallAt: isAutoCalling ? (session.nextAutoCallAt ?? null) : null,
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

  const isFinished = session.status === "FINISHED";
  const { data: fetchedResults } = useWinnerResultsQuery(sessionId, isFinished && !session.winnerResults?.length);
  const winnerResults = session.winnerResults?.length ? session.winnerResults : (fetchedResults ?? []);

  const claimSummary = useMemo<StripClaimSummary>(() => {
    const checkingNumbers: number[] = [];
    const winnerNumbers: number[] = [];
    const blockedNumbers: number[] = [];
    for (const c of myCartelas) {
      const cs = claims.get(c.id);
      if (cs?.phase === "submitting" || cs?.phase === "checking") checkingNumbers.push(c.cartelaNumber);
      else if (cs?.phase === "valid" || c.status === "WINNER") winnerNumbers.push(c.cartelaNumber);
      else if (cs?.phase === "invalid" || c.status === "BLOCKED") blockedNumbers.push(c.cartelaNumber);
    }
    return {
      checkingNumbers,
      winnerNumbers,
      blockedNumbers,
      externalCheckingNumber:
        liveState.checking && !liveState.checking.isMine ? (liveState.checking.cartelaNumber ?? null) : null,
    };
  }, [myCartelas, claims, liveState.checking]);

  const nextRegistration =
    operations?.registrationOpenGame && operations.registrationOpenGame.id !== session.id
      ? operations.registrationOpenGame
      : null;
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
    session.operationMode === "MANUAL" && session.status === "PLAYING" && !isChainPause;

  return (
    <div className="space-y-2 pb-2">
      {!isDeepLinkedSession && phase === "registrationOpen" && <BigGameAnnouncementBanner />}
      {!isOverrideHost && phase !== "registrationOpen" && (
        <BigGameLivePromptBanner currentSession={session} operations={operations} />
      )}

      {showMissedRoundSplit && nextRegistration ? (
        <>
          <MissedLiveGamePreview
            liveGame={session}
            phase={phase}
            calledBalls={liveState.calledBalls}
            isSpectatingFull={false}
            onToggleSpectate={() => setSpectateOverride(true)}
          />
          <RegistrationOpenCluster
            session={nextRegistration}
            ruleKey={nextRegistration.gameRule?.key ?? nextRegistration.ruleType ?? "ONE_LINE"}
            ruleName={getLocalizedRuleName(
              nextRegistration.gameRule?.key ?? nextRegistration.ruleType ?? "ONE_LINE",
              locale,
              nextRegistration.gameRule?.name,
            )}
            myRegisteredCount={myNextRegCount}
          />
          <ArenaRegistrationPanel session={nextRegistration} wallet={wallet} />
        </>
      ) : phase === "registrationOpen" ? (
        <>
          <RegistrationOpenCluster
            session={session}
            ruleKey={rule}
            ruleName={ruleName}
            myRegisteredCount={myCartelas.length}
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
            expanded={gameInfoExpanded}
            lastFinishedChainRound={lastFinishedChainRound}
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
            />
          )}
          {isPlaying && noWinnerGraceSeconds > 0 && phase !== "winnerWindow" && (
            <PhaseBanner
              tone="warn"
              pulse
              icon={<Hourglass className="h-4 w-4" />}
              title={`Final claim window (${noWinnerGraceSeconds}s)`}
              body="All 75 numbers drawn — claim completed BINGO now."
            />
          )}
          {phase === "review" && (
            <RoundFinishedBanner
              results={winnerResults}
              noWinner={session.status === "NO_WINNER"}
              onOpenBoards={winnerResults.length > 0 ? () => setBoardsSheetOpen(true) : undefined}
            />
          )}
          {(phase === "cancelled" || phase === "noPlayersJoined") && (
            <PhaseBanner
              tone="danger"
              icon={<XCircle className="h-4 w-4" />}
              title={phase === "noPlayersJoined" ? t("noPlayersTitle") : t("cancelledTitle")}
              body={t("refundedBody")}
            />
          )}

          {BALL_PHASES.has(phase) && (
            <CalledBallStrip
              balls={liveState.calledBalls}
              calledNumbersSet={liveState.calledNumbersSet}
              nextAutoCallAt={isPlaying ? session.nextAutoCallAt : null}
              isPaused={isPlaying && (liveState.checking != null || !session.nextAutoCallAt) && calledCount > 0}
              isSyncing={liveState.isSyncing}
              onResync={() => void resync(true)}
              gameInfoExpanded={gameInfoExpanded}
              onToggleGameInfo={() => setGameInfoExpanded((v) => !v)}
              sortMode={sortMode}
              onSortModeChange={handleSortModeChange}
              showSortControls={evaluations.length > 1}
              claimSummary={claimSummary}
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

          {nextRegistration && !missedRoundEligible && (
            <Link
              href={`/play/${nextRegistration.id}`}
              onClick={() => haptics.selection()}
              className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-black text-emerald-800 dark:text-emerald-200"
            >
              <span>{t("nextGameOpen")}</span>
              <span aria-hidden>→</span>
            </Link>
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
                    openAuthModal("guest_prompt");
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-xl bg-[#F5C542] px-2.5 py-1.5 text-[10px] font-black text-[#2B0A57]"
                >
                  <LogIn className="h-3 w-3" />
                  Sign In
                </button>
              )}
            </div>
          )}

          <ArenaCartelaList
            entries={evaluations}
            calledOnCardKeys={calledOnCardKeys}
            lastCalledNumber={lastBall?.number ?? null}
            claims={claims}
            claimsOpen={claimsOpen}
            sortMode={sortMode}
            onToggleMark={toggleMark}
            onClaim={handleClaim}
          />
        </>
      )}

      {boardsSheetOpen && winnerResults.length > 0 && (
        <WinnerDialog
          results={winnerResults}
          sessionId={sessionId}
          slotId={session.slotId}
          isChainGame={session.isChainGame}
          isBigGame={session.isBigGame}
          onClose={() => setBoardsSheetOpen(false)}
        />
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState, useMemo, useCallback, useReducer, useRef } from "react";
import {
  useCurrentOperations,
  CalledBallStrip,
  CallerBoardModal,
  WinnerDialog,
  gamesApi,
} from "@/features/games";
import {
  useMyCartelas,
  useAvailableCartelas,
  useRegisterCartelaMutation,
  CartelaCard,
  flattenCartelaMatrix,
} from "@/features/cartelas";
import { toast } from "sonner";
import {
  evaluateCartelaRule,
  GameRuleType,
} from "../cartela-pattern-evaluator";
import {
  liveGameReducer,
  LiveGameState,
  LiveResumeSyncCoordinator,
  serverClock,
  CalledBall,
} from "../live-state-engine";
import { ClaimButton } from "@/features/claims";
import { useSocket } from "@/lib/socket/socket-provider";
import { soundEffects } from "@/lib/audio/sound-effects";
import { useCurrentUser } from "@/features/auth";
import { useRouter } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import {
  enableClosingConfirmation,
  disableClosingConfirmation,
  useTelegramBackButton,
} from "@/lib/telegram/telegram-sdk";
import { useTranslations } from "next-intl";

interface LiveArenaViewProps {
  sessionIdProp?: string;
  showBackButton?: boolean;
}

type SortMode = "smart" | "lines" | "manual";

const initialLiveState: LiveGameState = {
  sessionId: null,
  status: "DISCONNECTED",
  highestOrder: 0,
  calledBalls: [],
  calledNumbersSet: new Set(),
  lastSyncAt: 0,
  isSyncing: false,
  syncGapDetected: false,
};

export function LiveArenaView({ sessionIdProp, showBackButton = false }: LiveArenaViewProps) {
  const router = useRouter();
  const t = useTranslations();
  const { data: operations } = useCurrentOperations();
  const { on, joinSession, leaveSession, isConnected } = useSocket();
  const { data: user } = useCurrentUser();

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const syncCoordinatorRef = useRef(new LiveResumeSyncCoordinator(750));

  // Determine active session
  const activeSession =
    operations?.liveGame && operations.liveGame.id === sessionIdProp
      ? operations.liveGame
      : operations?.liveGame ||
        operations?.checkingGame ||
        operations?.registrationOpenGame ||
        null;

  const sessionId = sessionIdProp || activeSession?.id;
  const activeRule: GameRuleType = (activeSession?.ruleType as GameRuleType) || "ANY_LINE";

  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: availableData } = useAvailableCartelas(sessionId);
  const registerMutation = useRegisterCartelaMutation();

  const handleQuickBuy = async (count: number = 1) => {
    if (!sessionId) return;
    const available = availableData?.cartelas || [];
    if (available.length === 0) {
      toast.error("No cartelas available for this round yet");
      return;
    }
    const selected = available.slice(0, count).map((c) => c.id);
    try {
      await registerMutation.mutateAsync({
        sessionId,
        cartelaIds: selected,
      });
      haptics.notification("success");
      toast.success(`Registered ${selected.length} cartela${selected.length > 1 ? "s" : ""}!`);
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to register cartelas";
      toast.error(msg);
    }
  };

  // Sorting mode state
  const [sortMode, setSortMode] = useState<SortMode>("smart");

  // Native Telegram Back Button support
  useTelegramBackButton(() => {
    router.replace("/");
  }, showBackButton);

  const [isBoardOpen, setIsBoardOpen] = useState(false);

  // Winner dialog state
  const [winnerInfo, setWinnerInfo] = useState<{
    isOpen: boolean;
    name?: string;
    prize?: number;
    cartelaNumber?: number;
  }>({ isOpen: false });

  // Marks map per cartelaId: Map<cartelaId, number[]>
  const [marksMap, setMarksMap] = useState<Record<string, number[]>>({});

  // Snapshot Sync: Monotonically catch up with server state
  const syncSessionSnapshot = useCallback(async () => {
    if (!sessionId) return;
    if (!syncCoordinatorRef.current.tryAcquireLock()) return;

    dispatch({ type: "SET_SYNCING", isSyncing: true });
    try {
      const serverBalls = await gamesApi.getCalledNumbers(sessionId);
      if (Array.isArray(serverBalls)) {
        dispatch({
          type: "RECONCILE_SNAPSHOT",
          sessionId,
          status: activeSession?.status || "PLAYING",
          balls: serverBalls,
        });
      }
    } catch {
      // Backend may be starting session
    } finally {
      syncCoordinatorRef.current.releaseLock();
      dispatch({ type: "SET_SYNCING", isSyncing: false });
    }
  }, [sessionId, activeSession]);

  // Sync server clock on mount or operations load
  useEffect(() => {
    if (activeSession?.updatedAt) {
      serverClock.syncWithServer(activeSession.updatedAt);
    }
  }, [activeSession?.updatedAt]);

  // Reconcile on connect and visibility change
  useEffect(() => {
    syncSessionSnapshot();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncSessionSnapshot();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncSessionSnapshot, isConnected]);

  // If a sequence gap was detected in monotonic order, trigger immediate resync
  useEffect(() => {
    if (liveState.syncGapDetected) {
      syncSessionSnapshot();
    }
  }, [liveState.syncGapDetected, syncSessionSnapshot]);

  // Prevent accidental TMA close during live active rounds
  useEffect(() => {
    if (activeSession?.status === "PLAYING") {
      enableClosingConfirmation();
    } else {
      disableClosingConfirmation();
    }

    return () => {
      disableClosingConfirmation();
    };
  }, [activeSession?.status]);

  // Join session room via socket and listen for real-time events
  useEffect(() => {
    if (!sessionId) return;

    joinSession(sessionId);

    const unsubCalled = on("game:number_called", (payload: unknown) => {
      const p = payload as { number: number; letter: string; order?: number; sessionId?: string };

      // Validate session ownership
      if (p.sessionId && p.sessionId !== sessionId) return;

      const ball: CalledBall = {
        number: p.number,
        letter: p.letter,
        order: p.order ?? liveState.highestOrder + 1,
      };

      dispatch({ type: "ADD_CALLED_BALL", sessionId, ball });
      soundEffects.announceBall(ball.letter, ball.number);
    });

    const unsubResolved = on("bingo:claim_resolved", (payload: unknown) => {
      const p = payload as { status: string; winnerName?: string; prizeAmount?: number; sessionId?: string };
      if (p.sessionId && p.sessionId !== sessionId) return;

      if (p.status === "VALID") {
        setWinnerInfo({
          isOpen: true,
          name: p.winnerName || "Player",
          prize: p.prizeAmount || activeSession?.prizePool,
        });
      }
    });

    return () => {
      leaveSession(sessionId);
      unsubCalled();
      unsubResolved();
    };
  }, [sessionId, liveState.highestOrder, on, joinSession, leaveSession, activeSession?.prizePool]);

  // Auto-mark numbers on my cartelas if user has auto-mark enabled
  useEffect(() => {
    if (!user?.autoMarkEnabled) return;

    myCartelas.forEach((cartela) => {
      const cells = flattenCartelaMatrix(cartela.matrix);
      const newMarks: number[] = [];

      cells.forEach((num, idx) => {
        if (num !== null && liveState.calledNumbersSet.has(num)) {
          newMarks.push(idx);
        }
      });

      if (newMarks.length > 0) {
        setMarksMap((prev) => ({
          ...prev,
          [cartela.id]: Array.from(new Set([...(prev[cartela.id] || []), ...newMarks])),
        }));
      }
    });
  }, [liveState.calledNumbersSet, myCartelas, user?.autoMarkEnabled]);

  const handleToggleMark = (cartelaId: string, cellIndex: number) => {
    haptics.selection();
    setMarksMap((prev) => {
      const existing = new Set(prev[cartelaId] || []);
      if (existing.has(cellIndex)) {
        existing.delete(cellIndex);
      } else {
        existing.add(cellIndex);
      }
      return {
        ...prev,
        [cartelaId]: Array.from(existing),
      };
    });
  };

  // Evaluate all cartelas with the pattern-agnostic evaluator
  const evaluatedCartelas = useMemo(() => {
    return myCartelas.map((c) => {
      const marks = new Set(marksMap[c.id] || []);
      const evalResult = evaluateCartelaRule(c.id, marks, activeRule);
      return {
        cartela: c,
        evalResult,
      };
    });
  }, [myCartelas, marksMap, activeRule]);

  // Sort cartelas according to selected sort mode
  const sortedCartelas = useMemo(() => {
    const list = [...evaluatedCartelas];
    if (sortMode === "smart") {
      // Smart: highest sortScore first (0 missing, then 1 missing, etc.)
      list.sort((a, b) => b.evalResult.sortScore - a.evalResult.sortScore);
    } else if (sortMode === "lines") {
      // Lines: highest completed lines first
      list.sort(
        (a, b) =>
          b.evalResult.completedClassicLineCount - a.evalResult.completedClassicLineCount,
      );
    }
    return list;
  }, [evaluatedCartelas, sortMode]);

  // Check if any cartela has a claim-ready winning pattern
  const readyCartela = useMemo(() => {
    const found = evaluatedCartelas.find((item) => item.evalResult.isClaimReady);
    return found?.cartela || null;
  }, [evaluatedCartelas]);

  // Check if any cartela is 1-away from winning
  const oneAwayCount = useMemo(() => {
    return evaluatedCartelas.filter((item) => item.evalResult.isOneAway).length;
  }, [evaluatedCartelas]);

  if (!activeSession) {
    return (
      <div className="space-y-4 py-4">
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/90 to-blue-950/40 p-8 text-center space-y-4 shadow-xl">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800 text-3xl shadow-inner">
            🎮
          </div>
          <div>
            <h3 className="text-lg font-black text-white">No Active Game</h3>
            <p className="mt-1 text-xs text-slate-400 max-w-xs">
              There is currently no live game in progress. Next round will appear here automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 border border-blue-500/20">
            <span className="h-2 w-2 rounded-full bg-blue-400 animate-ping" />
            <span className="text-[11px] font-bold text-blue-400">Listening for live session...</span>
          </div>
        </div>

        {operations?.nextSlots && operations.nextSlots.length > 0 && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              ⏰ Upcoming Games
            </h4>
            <div className="space-y-2">
              {operations.nextSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-xs font-bold text-slate-300">
                      #{slot.slotNumber}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white">Round #{slot.slotNumber}</p>
                      <p className="text-[10px] text-slate-400">
                        Entry Fee: <strong className="text-amber-400">{slot.entryFee} ETB</strong>
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 bg-slate-900 px-2 py-1 rounded-lg">
                    Scheduled
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Banner: Status, Round & Prize */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3 shadow-lg">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Game #{activeSession?.gameNumber ?? "Live"}
            </span>
            {activeSession?.roundNumber && (
              <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[9px] font-bold text-blue-400">
                Round {activeSession.roundNumber}
              </span>
            )}
          </div>
          <p className="text-sm font-black text-white">
            {activeSession?.status ?? "CONNECTING..."}
          </p>
        </div>

        <div className="text-right">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            {t("prizePool")}
          </span>
          <p className="text-base font-black text-amber-400">
            {(activeSession?.prizePool ?? 0).toLocaleString()} ETB
          </p>
        </div>
      </div>

      {/* Near-Win Alert Banner */}
      {oneAwayCount > 0 && !readyCartela && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300 animate-pulse">
          <div className="flex items-center gap-2">
            <span>🔥</span>
            <span>
              {oneAwayCount === 1
                ? "1 Card is 1 Away from BINGO!"
                : `${oneAwayCount} Cards are 1 Away from BINGO!`}
            </span>
          </div>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-400">
            NEAR WIN
          </span>
        </div>
      )}

      {/* Called Ball Strip */}
      <CalledBallStrip
        balls={liveState.calledBalls}
        onOpenBoard={() => setIsBoardOpen(true)}
      />

      {/* Claim Button */}
      {sessionId && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={readyCartela?.id}
          isEligible={Boolean(readyCartela)}
        />
      )}

      {/* Cartelas Section Header & Sort Controls */}
      <div className="pt-2">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            My Cartelas ({myCartelas.length})
          </h3>

          {myCartelas.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5">
              {(["smart", "lines", "manual"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setSortMode(mode);
                  }}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase transition ${
                    sortMode === mode
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}
        </div>

        {myCartelas.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/60 p-6 text-center space-y-3">
            <span className="text-3xl">🎟️</span>
            <div>
              <p className="text-sm font-bold text-white">Join This Round!</p>
              <p className="mt-1 text-xs text-slate-400">
                Card Price: <strong className="text-amber-400">{activeSession?.entryFee ?? 10} ETB</strong>
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1 w-full max-w-xs">
              <button
                type="button"
                onClick={() => handleQuickBuy(1)}
                disabled={registerMutation.isPending}
                className="flex-1 rounded-2xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-500 active:scale-95 disabled:opacity-50"
              >
                {registerMutation.isPending ? "Buying..." : "+1 Card"}
              </button>
              <button
                type="button"
                onClick={() => handleQuickBuy(2)}
                disabled={registerMutation.isPending}
                className="flex-1 rounded-2xl bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/30 hover:bg-indigo-500 active:scale-95 disabled:opacity-50"
              >
                {registerMutation.isPending ? "Buying..." : "+2 Cards"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            {sortedCartelas.map(({ cartela, evalResult }) => (
              <div
                key={cartela.id}
                className={`relative w-full rounded-2xl transition-all ${
                  evalResult.isClaimReady
                    ? "ring-4 ring-amber-400 shadow-xl shadow-amber-500/30"
                    : evalResult.isOneAway
                      ? "ring-2 ring-amber-500/70 shadow-md shadow-amber-500/20"
                      : ""
                }`}
              >
                {/* 1-Away Badge Overlay */}
                {evalResult.isOneAway && !evalResult.isClaimReady && (
                  <div className="absolute -top-2.5 right-4 z-10 flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-md">
                    <span>⚡</span>
                    <span>1 TO BINGO</span>
                  </div>
                )}

                <CartelaCard
                  cartelaNumber={cartela.cartelaNumber}
                  matrix={cartela.matrix}
                  markedIndices={new Set(marksMap[cartela.id] || [])}
                  calledNumbersSet={liveState.calledNumbersSet}
                  onToggleMark={(idx) => handleToggleMark(cartela.id, idx)}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Caller Board Modal */}
      <CallerBoardModal
        isOpen={isBoardOpen}
        onClose={() => setIsBoardOpen(false)}
        calledNumbersSet={liveState.calledNumbersSet}
      />

      {/* Winner Announcement Dialog */}
      <WinnerDialog
        isOpen={winnerInfo.isOpen}
        onClose={() => setWinnerInfo({ isOpen: false })}
        winnerName={winnerInfo.name}
        prizeAmount={winnerInfo.prize}
        cartelaNumber={winnerInfo.cartelaNumber}
      />
    </div>
  );
}

"use client";

import React, { useEffect, useState, useMemo, useCallback, useReducer, useRef } from "react";
import {
  useCurrentOperations,
  CalledBallStrip,
  CallerBoardModal,
  WinnerDialog,
  CollapsibleLiveHeader,
  gamesApi,
} from "@/features/games";
import {
  useMyCartelas,
  useAvailableCartelas,
  useRegisterCartelaMutation,
  CartelaCard,
  CartelaPickerGrid,
  BulkRegistrationBar,
  type AvailableCartelaItem,
  flattenCartelaMatrix,
} from "@/features/cartelas";
import { useWalletQuery } from "@/features/wallet";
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
import { useAuth } from "@/features/auth";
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
  const { user, isAuthenticated, requireAuth } = useAuth();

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
  const { data: userWallet } = useWalletQuery();
  const registerMutation = useRegisterCartelaMutation();

  const [selectedPickerIds, setSelectedPickerIds] = useState<Set<string>>(new Set());

  // Available cartelas mapped with owned state
  const myCartelaIdsSet = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);
  const pickerItems: AvailableCartelaItem[] = useMemo(() => {
    const list = availableData?.cartelas || [];
    return list.map((c) => ({
      id: c.id,
      cartelaNumber: c.cartelaNumber,
      matrix: (c as { matrix?: number[][] }).matrix,
      isOwned: myCartelaIdsSet.has(c.id),
      isHeld: false,
    }));
  }, [availableData?.cartelas, myCartelaIdsSet]);

  const handleTogglePickerSelect = (id: string) => {
    setSelectedPickerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleQuickPick = (count: number) => {
    const available = pickerItems.filter((c) => !c.isOwned);
    const unselected = available.filter((c) => !selectedPickerIds.has(c.id));
    const additions = unselected.slice(0, count).map((c) => c.id);
    setSelectedPickerIds((prev) => new Set([...prev, ...additions]));
  };

  const handleFilterPick = (type: "odds" | "evens" | "random" | "clear") => {
    if (type === "clear") {
      setSelectedPickerIds(new Set());
      return;
    }
    const available = pickerItems.filter((c) => !c.isOwned);
    let picked: string[] = [];
    if (type === "odds") {
      picked = available.filter((c) => c.cartelaNumber % 2 !== 0).slice(0, 5).map((c) => c.id);
    } else if (type === "evens") {
      picked = available.filter((c) => c.cartelaNumber % 2 === 0).slice(0, 5).map((c) => c.id);
    } else if (type === "random") {
      const shuffled = [...available].sort(() => 0.5 - Math.random());
      picked = shuffled.slice(0, 3).map((c) => c.id);
    }
    setSelectedPickerIds(new Set(picked));
  };

  const handleRegisterSelected = async () => {
    if (!sessionId || selectedPickerIds.size === 0) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const confirmMsg = "Signed in! Please review and confirm your cartela selection.";
        toast.info(confirmMsg);
      }, "guest_prompt");
      return;
    }
    try {
      await registerMutation.mutateAsync({
        sessionId,
        cartelaIds: Array.from(selectedPickerIds),
      });
      haptics.notification("success");
      const successMsg = `Successfully registered ${selectedPickerIds.size} cartela(s)!`;
      toast.success(successMsg);
      setSelectedPickerIds(new Set());
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to register cartelas";
      toast.error(msg);
    }
  };

  const handleQuickBuy = async (count: number = 1) => {
    if (!sessionId) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const quickBuyMsg = "Signed in! Tap quick buy to confirm purchasing cartelas.";
        toast.info(quickBuyMsg);
      }, "guest_prompt");
      return;
    }
    const available = availableData?.cartelas || [];
    if (available.length === 0) {
      const noCartelasMsg = "No cartelas available for this round yet";
      toast.error(noCartelasMsg);
      return;
    }
    const selected = available.slice(0, count).map((c) => c.id);
    try {
      await registerMutation.mutateAsync({
        sessionId,
        cartelaIds: selected,
      });
      haptics.notification("success");
      const successMsg = `Registered ${selected.length} cartela${selected.length > 1 ? "s" : ""}!`;
      toast.success(successMsg);
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to register cartelas";
      toast.error(msg);
    }
  };

  // Sorting mode state
  const [sortMode, setSortMode] = useState<SortMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("fb_cartela_sort_mode");
      if (saved === "smart" || saved === "lines" || saved === "manual") return saved;
    }
    return "smart";
  });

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
        <div className="flex flex-col items-center justify-center rounded-3xl border border-border bg-card p-8 text-center space-y-4 shadow-sm transition-colors">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-raised border border-border text-3xl shadow-inner">
            🎮
          </div>
          <div>
            <h3 className="text-lg font-black text-foreground">No Active Game</h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-xs">
              There is currently no live game in progress. Next round will appear here automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-purple-700/10 px-3 py-1 border border-purple-700/20">
            <span className="h-2 w-2 rounded-full bg-purple-600 dark:bg-amber-400 animate-ping" />
            <span className="text-[11px] font-bold text-purple-700 dark:text-amber-400">Listening for live session...</span>
          </div>
        </div>

        {operations?.nextSlots && operations.nextSlots.length > 0 && (
          <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              ⏰ Upcoming Games
            </h4>
            <div className="space-y-2">
              {operations.nextSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-card border border-border text-xs font-bold text-foreground">
                      #{slot.slotNumber}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-foreground">Round #{slot.slotNumber}</p>
                      <p className="text-[10px] text-muted-foreground">
                        Entry Fee: <strong className="text-amber-600 dark:text-amber-400">{slot.entryFee} ETB</strong>
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-muted-foreground bg-card border border-border px-2 py-1 rounded-lg">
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
      {/* 1. Collapsible Live Header (Compact on Draw, Expands for Metadata) */}
      <CollapsibleLiveHeader
        gameNumber={activeSession?.gameNumber ?? "Live"}
        roundNumber={activeSession?.roundNumber ?? 1}
        status={activeSession?.status ?? "CONNECTING..."}
        prizePool={activeSession?.prizePool ?? 0}
        ruleType={activeRule}
        calledBalls={liveState.calledBalls}
        onOpenCallerBoard={() => setIsBoardOpen(true)}
      />

      {/* 2. Open Registration Section (When status is READY/NEXT or player has 0 cards) */}
      {(activeSession?.status === "READY" || activeSession?.status === "NEXT" || operations?.registrationOpenGame?.id === sessionId || myCartelas.length === 0) && (
        <div className="space-y-3">
          <BulkRegistrationBar
            entryFee={activeSession?.entryFee ?? 10}
            userBalance={userWallet?.balance ?? 0}
            selectedCount={selectedPickerIds.size}
            onQuickPick={handleQuickPick}
            onFilterPick={handleFilterPick}
            onRegister={handleRegisterSelected}
            isRegistering={registerMutation.isPending}
          />

          <CartelaPickerGrid
            cartelas={pickerItems}
            selectedIds={selectedPickerIds}
            onToggleSelect={handleTogglePickerSelect}
            isLoading={!availableData}
          />
        </div>
      )}

      {/* 3. Near-Win Alert Banner */}
      {oneAwayCount > 0 && !readyCartela && (
        <div className="flex items-center justify-between rounded-2xl border border-red-500/80 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-400 animate-pulse shadow-sm">
          <div className="flex items-center gap-2">
            <span>🔥</span>
            <span>
              {oneAwayCount === 1
                ? "1 Card is 1 Away from BINGO!"
                : `${oneAwayCount} Cards are 1 Away from BINGO!`}
            </span>
          </div>
          <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm">
            NEAR WIN
          </span>
        </div>
      )}

      {/* 4. Claim Button (Appears when winning pattern is ready) */}
      {sessionId && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={readyCartela?.id}
          isEligible={Boolean(readyCartela)}
        />
      )}

      {/* 5. Cartelas Section Header & Sort Controls */}
      {myCartelas.length > 0 && (
        <div className="pt-1">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              My Live Cartelas ({myCartelas.length})
            </h3>

            {myCartelas.length > 1 && (
              <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
                {(["smart", "lines", "manual"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      setSortMode(mode);
                      if (typeof window !== "undefined") {
                        localStorage.setItem("fb_cartela_sort_mode", mode);
                      }
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                      sortMode === mode
                        ? "bg-purple-600 dark:bg-amber-500 text-white dark:text-slate-950 font-black shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-4">
            {sortedCartelas.map(({ cartela, evalResult }) => (
              <div
                key={cartela.id}
                className="w-full flex justify-center"
              >
                <CartelaCard
                  cartelaNumber={cartela.cartelaNumber}
                  matrix={cartela.matrix}
                  markedIndices={new Set(marksMap[cartela.id] || [])}
                  calledNumbersSet={liveState.calledNumbersSet}
                  onToggleMark={(idx) => handleToggleMark(cartela.id, idx)}
                  isOneAway={evalResult.isOneAway}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Caller Board Modal (All 75 numbers) */}
      <CallerBoardModal
        isOpen={isBoardOpen}
        onClose={() => setIsBoardOpen(false)}
        calledNumbersSet={liveState.calledNumbersSet}
      />

      {/* 7. Winner Announcement Dialog (Winning Board Reveal + Countdown) */}
      <WinnerDialog
        isOpen={winnerInfo.isOpen}
        onClose={() => setWinnerInfo({ isOpen: false })}
        winnerName={winnerInfo.name}
        prizeAmount={winnerInfo.prize}
        cartelaNumber={winnerInfo.cartelaNumber}
        pauseEndsAt={activeSession?.updatedAt ? new Date(activeSession.updatedAt).getTime() + 15000 : null}
      />
    </div>
  );
}

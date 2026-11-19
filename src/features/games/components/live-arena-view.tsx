"use client";

import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Flame, Sparkles, Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import {
  gameKeys,
  gamesApi,
  useCancelReservationMutation,
  useConfirmReservationMutation,
  useCurrentOperations,
  useRegistrationStateQuery,
  useReserveCartelaMutation,
} from "@/features/games";
import { CalledBallStrip } from "./called-ball-strip";
import { CallerBoardModal } from "./caller-board-modal";
import { WinnerDialog } from "./winner-dialog";
import { CollapsibleLiveHeader } from "./collapsible-live-header";
import { ChainRoundLadder } from "./chain-round-ladder";
import { WinnerWindowBanner } from "./winner-window-banner";
import { CartelaReservationSheet } from "./cartela-reservation-sheet";
import {
  BulkRegistrationBar,
  CartelaCard,
  CartelaPickerGrid,
  cartelaKeys,
  flattenCartelaMatrix,
  FREE_CELL_INDEX,
  useAvailableCartelas,
  useMyCartelas,
  useRegisterCartelaMutation,
  type AvailableCartelaItem,
  type RegistrationPaymentSource,
} from "@/features/cartelas";
import { useWalletQuery } from "@/features/wallet";
import { useFeatureSettingsQuery } from "@/features/settings";
import { evaluateCartelaRule, type GameRuleType } from "../cartela-pattern-evaluator";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import {
  type CalledBall,
  initialLiveState,
  liveGameReducer,
  LiveResumeSyncCoordinator,
  serverClock,
} from "../live-state-engine";
import { resolveLivePresentationPhase } from "../live-presentation-phase";
import type { CartelaReservationResult } from "../games.types";
import { claimsApi, ClaimButton } from "@/features/claims";
import { useSocket } from "@/lib/socket/socket-provider";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { soundEffects } from "@/lib/audio/sound-effects";
import { useAuth } from "@/features/auth";
import { haptics } from "@/lib/telegram/haptics";
import {
  disableClosingConfirmation,
  enableClosingConfirmation,
  useTelegramBackButton,
} from "@/lib/telegram/telegram-sdk";
import { CURRENCY } from "@/lib/utils/money.util";

interface LiveArenaViewProps {
  sessionIdProp?: string;
  showBackButton?: boolean;
}

type SortMode = "smart" | "lines" | "manual";

export function LiveArenaView({ sessionIdProp, showBackButton = false }: LiveArenaViewProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { data: operations } = useCurrentOperations();
  const { on, joinSession, leaveSession, isConnected } = useSocket();
  const { user, isAuthenticated, requireAuth } = useAuth();
  const { data: featureSettings } = useFeatureSettingsQuery();

  const [liveState, dispatch] = useReducer(liveGameReducer, initialLiveState);
  const syncCoordinatorRef = useRef(new LiveResumeSyncCoordinator(750));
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
  const activeRule: GameRuleType =
    activeSession?.gameRule?.key || activeSession?.ruleType || "ONE_LINE";
  const localizedRuleName = getLocalizedRuleName(
    activeRule,
    locale,
    activeSession?.gameRule?.name,
  );

  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: availableData } = useAvailableCartelas(sessionId);
  const { data: registrationState } = useRegistrationStateQuery(
    sessionId,
    Boolean(sessionId),
  );
  const { data: userWallet } = useWalletQuery();
  const registerMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const confirmReservationMutation = useConfirmReservationMutation();
  const cancelReservationMutation = useCancelReservationMutation();

  const [selectedPickerIds, setSelectedPickerIds] = useState<Set<string>>(new Set());
  const [paymentSource, setPaymentSource] =
    useState<RegistrationPaymentSource>("MONEY_WALLET");
  const [activeReservation, setActiveReservation] =
    useState<CartelaReservationResult | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("fb_cartela_sort_mode");
      if (saved === "smart" || saved === "lines" || saved === "manual") return saved;
    }
    return "smart";
  });

  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const [marksMap, setMarksMap] = useState<Record<string, number[]>>({});
  const [winnerInfo, setWinnerInfo] = useState<{
    isOpen: boolean;
    name?: string;
    prize?: number;
    cartelaNumber?: number;
    matrix?: number[][];
    winningIndices?: number[];
  }>({ isOpen: false });

  // Reset marks, session state and dedupes seamlessly when game session transitions
  const lastSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (sessionId && lastSessionIdRef.current && lastSessionIdRef.current !== sessionId) {
      setMarksMap({});
      dispatch({ type: "RESET_SESSION" });
      autoClaimedKeysRef.current.clear();
      setWinnerInfo({ isOpen: false });
    }
    lastSessionIdRef.current = sessionId || null;
  }, [sessionId]);

  useTelegramBackButton(() => {
    router.replace("/");
  }, showBackButton);

  const myCartelaIdsSet = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);
  const heldOtherSet = useMemo(() => {
    const s = new Set<string>();
    (registrationState?.reservedCartelas ?? []).forEach((r) => {
      if (r.owner === "RESERVED_OTHER") s.add(r.cartelaId);
    });
    (registrationState?.registeredCartelas ?? []).forEach((r) => {
      if (r.owner === "OTHER") s.add(r.cartelaId);
    });
    return s;
  }, [registrationState]);

  const pickerItems: AvailableCartelaItem[] = useMemo(() => {
    const list = availableData?.cartelas || [];
    return list.map((c) => ({
      id: c.id,
      cartelaNumber: c.cartelaNumber,
      matrix: c.matrix,
      isOwned: myCartelaIdsSet.has(c.id),
      isHeld: heldOtherSet.has(c.id),
    }));
  }, [availableData?.cartelas, heldOtherSet, myCartelaIdsSet]);

  const phase = resolveLivePresentationPhase({
    game: activeSession,
    calledNumbersCount: liveState.calledBalls.length,
  });

  const autoMarkEnabled = Boolean(
    (featureSettings?.autoMarkGranted ?? user?.autoMarkGranted) &&
      (featureSettings?.autoMarkEnabled ?? user?.autoMarkEnabled),
  );
  const autoBingoEnabled = Boolean(
    (featureSettings?.autoBingoGranted ?? user?.autoBingoGranted) &&
      (featureSettings?.autoBingoEnabled ?? user?.autoBingoEnabled),
  );

  const canUseBonus = Boolean(userWallet && userWallet.bonusCartelas > 0 && !activeSession?.isBigGame);
  const canUseBigTicket = Boolean(
    userWallet && userWallet.bigGameTicketBalance > 0 && activeSession?.isBigGame,
  );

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
      // Backend may be transitioning round
    } finally {
      syncCoordinatorRef.current.releaseLock();
      dispatch({ type: "SET_SYNCING", isSyncing: false });
    }
  }, [sessionId, activeSession]);

  useEffect(() => {
    if (activeSession?.updatedAt) {
      serverClock.syncWithServer(activeSession.updatedAt);
    }
  }, [activeSession?.updatedAt]);

  useEffect(() => {
    void syncSessionSnapshot();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncSessionSnapshot();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [syncSessionSnapshot, isConnected]);

  useEffect(() => {
    if (liveState.syncGapDetected) {
      void syncSessionSnapshot();
    }
  }, [liveState.syncGapDetected, syncSessionSnapshot]);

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

  // Socket room lifecycle & full live game listener suite
  useEffect(() => {
    if (!sessionId) return;
    joinSession(sessionId);

    // 1. Number called
    const unsubCalled = on(SOCKET_EVENTS.GAME_NUMBER_CALLED, (payload: unknown) => {
      const p = payload as {
        number: number;
        letter: string;
        callOrder?: number;
        order?: number;
        sessionId?: string;
      };
      if (p.sessionId && p.sessionId !== sessionId) return;

      const ball: CalledBall = {
        number: Number(p.number),
        letter: String(p.letter || ""),
        order: Number(p.callOrder ?? p.order ?? liveState.highestOrder + 1),
      };
      dispatch({ type: "ADD_CALLED_BALL", sessionId, ball });
      soundEffects.announceBall(ball.letter, ball.number);
    });

    // 2. Game status changed (NEXT -> READY -> PLAYING -> CHECKING -> WINNER_WINDOW -> FINISHED)
    const unsubStatus = on(SOCKET_EVENTS.GAME_STATUS_CHANGED, (payload: unknown) => {
      const p = payload as {
        sessionId?: string;
        newStatus?: string;
        status?: string;
        previousStatus?: string;
      };
      if (p.sessionId && p.sessionId !== sessionId) return;

      const nextStatus = p.newStatus || p.status;
      if (nextStatus) {
        dispatch({ type: "SET_STATUS", status: nextStatus });
        if (nextStatus === "PLAYING") {
          void soundEffects.playSound("game_start");
        } else if (nextStatus === "WINNER_WINDOW") {
          void soundEffects.playSound("winner_window");
        }
      }

      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
    });

    // 3. Claim checking pause
    const unsubChecking = on(SOCKET_EVENTS.GAME_BINGO_CHECKING, (payload: unknown) => {
      const p = payload as {
        sessionId?: string;
        claimAttemptId?: string;
        claimantName?: string;
        claimantUserId?: string;
      };
      if (p.sessionId && p.sessionId !== sessionId) return;

      dispatch({
        type: "SET_CHECKING",
        isChecking: true,
        claimant: p.claimantName || "Player",
      });
    });

    // 4. Bingo valid (winner identified)
    const unsubValid = on(SOCKET_EVENTS.GAME_BINGO_VALID, (payload: unknown) => {
      const p = payload as {
        winnerName?: string;
        prizeAmount?: number;
        cartelaNumber?: number;
        sessionId?: string;
        matrix?: number[][];
        winningIndices?: number[];
      };
      if (p.sessionId && p.sessionId !== sessionId) return;

      dispatch({ type: "SET_CHECKING", isChecking: false });
      setWinnerInfo({
        isOpen: true,
        name: p.winnerName || "Lucky Player",
        prize: p.prizeAmount ?? activeSession?.prizePool,
        cartelaNumber: p.cartelaNumber,
        matrix: p.matrix,
        winningIndices: p.winningIndices,
      });
      void soundEffects.playSound("winner_window");
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    });

    // 5. Bingo invalid (claim rejected)
    const unsubInvalid = on(SOCKET_EVENTS.GAME_BINGO_INVALID, (payload: unknown) => {
      const p = payload as { reason?: string; message?: string; sessionId?: string };
      if (p.sessionId && p.sessionId !== sessionId) return;

      dispatch({ type: "SET_CHECKING", isChecking: false });
      const errMsg = p.reason || p.message || t("claimInvalid");
      toast.error(errMsg);
    });

    // 6. Winner window started (multi-winner countdown)
    const unsubWinnerWindow = on(
      SOCKET_EVENTS.GAME_WINNER_WINDOW_STARTED,
      (payload: unknown) => {
        const p = payload as {
          sessionId?: string;
          endsAt?: string;
          durationMs?: number;
        };
        if (p.sessionId && p.sessionId !== sessionId) return;

        const endsAt =
          p.endsAt ||
          new Date(Date.now() + (p.durationMs ?? 10000)).toISOString();
        dispatch({ type: "START_WINNER_WINDOW", endsAt });
        void soundEffects.playSound("winner_window");
      },
    );

    // 7. Cartelas updated (reservations / registrations by any player)
    const unsubCartelasUpdated = on(
      SOCKET_EVENTS.SESSION_CARTELAS_UPDATED,
      (payload: unknown) => {
        const p = payload as { sessionId?: string };
        if (p.sessionId && p.sessionId !== sessionId) return;

        void queryClient.invalidateQueries({
          queryKey: cartelaKeys.available(sessionId),
        });
        void queryClient.invalidateQueries({
          queryKey: gameKeys.registrationState(sessionId),
        });
      },
    );

    // 8. My cartela registered confirmation
    const unsubMyCartela = on(
      SOCKET_EVENTS.MY_CARTELA_REGISTERED,
      (payload: unknown) => {
        const p = payload as { sessionId?: string };
        if (p.sessionId && p.sessionId !== sessionId) return;

        void queryClient.invalidateQueries({
          queryKey: cartelaKeys.myCartelas(sessionId),
        });
        void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      },
    );

    // 9. Game finished (settlement & round recap)
    const unsubFinished = on(SOCKET_EVENTS.GAME_FINISHED, (payload: unknown) => {
      const p = payload as {
        sessionId?: string;
        winners?: Array<{
          winnerName: string;
          prizeAmount: number;
          cartelaNumber: number;
          matrix?: number[][];
          winningIndices?: number[];
        }>;
      };
      if (p.sessionId && p.sessionId !== sessionId) return;

      if (p.winners && p.winners.length > 0) {
        const primary = p.winners[0];
        setWinnerInfo({
          isOpen: true,
          name: primary.winnerName,
          prize: primary.prizeAmount,
          cartelaNumber: primary.cartelaNumber,
          matrix: primary.matrix,
          winningIndices: primary.winningIndices,
        });
      }
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    });

    // 10. Wallet updated
    const unsubWallet = on(SOCKET_EVENTS.WALLET_UPDATED, () => {
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    });

    return () => {
      leaveSession(sessionId);
      unsubCalled();
      unsubStatus();
      unsubChecking();
      unsubValid();
      unsubInvalid();
      unsubWinnerWindow();
      unsubCartelasUpdated();
      unsubMyCartela();
      unsubFinished();
      unsubWallet();
    };
  }, [
    sessionId,
    liveState.highestOrder,
    on,
    joinSession,
    leaveSession,
    activeSession?.prizePool,
    queryClient,
    t,
  ]);

  // Auto-Mark numbers across user's boards
  useEffect(() => {
    if (!autoMarkEnabled) return;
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
  }, [liveState.calledNumbersSet, myCartelas, autoMarkEnabled]);

  const handleToggleMark = (cartelaId: string, cellIndex: number) => {
    haptics.selection();
    void soundEffects.playSound("card_dab");
    setMarksMap((prev) => {
      const existing = new Set(prev[cartelaId] || []);
      if (existing.has(cellIndex)) existing.delete(cellIndex);
      else existing.add(cellIndex);
      return { ...prev, [cartelaId]: Array.from(existing) };
    });
  };

  const evaluatedCartelas = useMemo(() => {
    return myCartelas.map((c) => {
      const marks = new Set(marksMap[c.id] || []);
      marks.add(FREE_CELL_INDEX);
      const evalResult = evaluateCartelaRule(c.id, marks, activeRule);
      return { cartela: c, evalResult };
    });
  }, [myCartelas, marksMap, activeRule]);

  const sortedCartelas = useMemo(() => {
    const list = [...evaluatedCartelas];
    if (sortMode === "smart") {
      list.sort((a, b) => b.evalResult.sortScore - a.evalResult.sortScore);
    } else if (sortMode === "lines") {
      list.sort(
        (a, b) =>
          b.evalResult.completedClassicLineCount - a.evalResult.completedClassicLineCount,
      );
    }
    return list;
  }, [evaluatedCartelas, sortMode]);

  const readyCartela = useMemo(
    () => evaluatedCartelas.find((item) => item.evalResult.isClaimReady)?.cartela || null,
    [evaluatedCartelas],
  );

  // Auto-Bingo trigger when granted + enabled + claim-ready during live round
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

  const oneAwayCount = useMemo(
    () => evaluatedCartelas.filter((item) => item.evalResult.isOneAway).length,
    [evaluatedCartelas],
  );

  const handleTogglePickerSelect = (id: string) => {
    setSelectedPickerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleQuickReserveSingle = async (cartelaId: string, cartelaNumber: number) => {
    if (!sessionId) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const signInNote = "Signed in! Tap any card to hold it.";
        toast.info(signInNote);
      }, "guest_prompt");
      return;
    }
    try {
      const res = await reserveMutation.mutateAsync({ sessionId, cartelaId });
      setActiveReservation({ ...res, cartelaNumber: res.cartelaNumber ?? cartelaNumber });
      haptics.selection();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Could not hold cartela";
      toast.error(errMsg);
    }
  };

  const handleQuickPick = (count: number) => {
    const available = pickerItems.filter((c) => !c.isOwned && !c.isHeld);
    const unselected = available.filter((c) => !selectedPickerIds.has(c.id));
    const additions = unselected.slice(0, count).map((c) => c.id);
    setSelectedPickerIds((prev) => new Set([...prev, ...additions]));
  };

  const handleFilterPick = (type: "odds" | "evens" | "random" | "clear") => {
    if (type === "clear") {
      setSelectedPickerIds(new Set());
      return;
    }
    const available = pickerItems.filter((c) => !c.isOwned && !c.isHeld);
    let picked: string[] = [];
    if (type === "random") {
      picked = [...available]
        .sort(() => 0.5 - Math.random())
        .slice(0, 3)
        .map((c) => c.id);
    } else if (type === "odds") {
      picked = available
        .filter((c) => c.cartelaNumber % 2 !== 0)
        .slice(0, 5)
        .map((c) => c.id);
    } else {
      picked = available
        .filter((c) => c.cartelaNumber % 2 === 0)
        .slice(0, 5)
        .map((c) => c.id);
    }
    setSelectedPickerIds(new Set(picked));
  };

  const handleRegisterSelected = async () => {
    if (!sessionId || selectedPickerIds.size === 0) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const confirmMsg = "Signed in! Review and confirm your cartela purchase.";
        toast.info(confirmMsg);
      }, "guest_prompt");
      return;
    }

    const cartelasToRegister = Array.from(selectedPickerIds).map((id) => {
      const item = pickerItems.find((p) => p.id === id);
      return {
        cartelaId: id,
        cartelaNumber: item?.cartelaNumber ?? 1,
      };
    });

    const resolvedSlotId =
      activeSession?.gameSlotId || activeSession?.gameSlot?.id || activeSession?.id;

    try {
      await registerMutation.mutateAsync({
        sessionId,
        slotId: resolvedSlotId,
        cartelas: cartelasToRegister,
        cartelaIds: Array.from(selectedPickerIds),
        paymentSource,
      });
      haptics.notification("success");
      const okMsg = `Registered ${selectedPickerIds.size} cartela(s)!`;
      toast.success(okMsg);
      setSelectedPickerIds(new Set());
    } catch (err) {
      haptics.notification("error");
      const errMsg = err instanceof Error ? err.message : "Failed to register cartelas";
      toast.error(errMsg);
    }
  };

  if (phase === "noActiveGame" || !activeSession) {
    return (
      <div className="space-y-4 py-2">
        <div className="flex flex-col items-center justify-center rounded-3xl border border-border bg-card p-7 text-center shadow-sm space-y-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
            <Sparkles className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-lg font-black text-foreground">No Active Round</h3>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Waiting for the next round to open. Big Game & scheduled slots appear below.
            </p>
          </div>
          <Link
            href="/play/big-game"
            onClick={() => haptics.selection()}
            className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-black text-amber-600 dark:text-amber-300"
          >
            <Ticket className="h-4 w-4" />
            <span>Open Big Game Hub →</span>
          </Link>
        </div>

        {operations?.nextSlots && operations.nextSlots.length > 0 && (
          <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("upcomingGames")}
            </h4>
            <div className="space-y-2">
              {operations.nextSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised p-3"
                >
                  <div>
                    <p className="text-xs font-extrabold text-foreground">
                      {slot.name || `Round #${slot.slotNumber ?? "Next"}`}
                    </p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      Entry: {slot.entryFee.toLocaleString()} {CURRENCY}
                    </p>
                  </div>
                  <span className="rounded-lg border border-border bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                    {slot.category || "STANDARD"}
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
    <div className="space-y-3.5 pb-4">
      <CollapsibleLiveHeader
        gameNumber={activeSession.gameNumber ?? "Live"}
        roundNumber={activeSession.roundIndex ?? activeSession.roundNumber ?? 1}
        status={phase}
        prizePool={activeSession.prizePool ?? 0}
        ruleType={localizedRuleName}
        calledBalls={liveState.calledBalls}
        onOpenCallerBoard={() => setIsBoardOpen(true)}
      />

      {/* Big Game Banner Shortcut if live Big Game exists alongside */}
      {operations?.bigGame && operations.bigGame.id !== activeSession.id && (
        <Link
          href="/play/big-game"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between rounded-2xl border border-amber-500/35 bg-gradient-to-r from-purple-900/20 to-amber-500/15 px-3.5 py-2.5 text-xs"
        >
          <span className="font-black text-foreground">🏆 {t("bigGame")} Live</span>
          <span className="font-bold text-amber-500 tabular-nums">
            {operations.bigGame.prizePool.toLocaleString()} {CURRENCY} →
          </span>
        </Link>
      )}

      {/* Chain Game Round Progress Ladder */}
      <ChainRoundLadder session={activeSession} />

      {/* Winner Window / Chain Inter-Round Pause Countdown */}
      {(phase === "winnerWindow" || phase === "interRoundPause") && (
        <WinnerWindowBanner
          winnerWindowEndsAt={liveState.winnerWindowEndsAt || activeSession.winnerWindowEndsAt}
          isChainPause={phase === "interRoundPause"}
          roundPausedUntil={activeSession.roundPausedUntil}
        />
      )}

      {/* Preparing Game Countdown Banner */}
      {phase === "preparingGame" && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-center">
          <p className="text-xs font-black text-amber-600 dark:text-amber-300">
            Registration Closed — Preparing First Ball...
          </p>
        </div>
      )}

      {/* Checking Claim Pause Banner */}
      {(liveState.isChecking || phase === "checking") && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-4 py-3 text-center animate-pulse">
          <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
          <p className="text-xs font-black text-amber-500">
            Verifying BINGO claim by {liveState.checkingClaimant || "a player"}... Number calls paused.
          </p>
        </div>
      )}

      {/* Game Finished / Round Review Banner */}
      {phase === "review" && (
        <div className="rounded-2xl border border-purple-500/40 bg-purple-500/10 px-4 py-3 text-center space-y-1">
          <p className="text-xs font-black text-purple-700 dark:text-purple-300">
            Game Round Finished
          </p>
          <p className="text-[10px] text-muted-foreground">
            Waiting for next game to begin... Next round queues automatically.
          </p>
        </div>
      )}

      {/* Registration Open Section */}
      {phase === "registrationOpen" && (
        <div className="space-y-3">
          {/* Payment Source Selector when user has Bonus or Big Game Tickets */}
          {(canUseBonus || canUseBigTicket) && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-card p-2">
              <button
                type="button"
                onClick={() => setPaymentSource("MONEY_WALLET")}
                className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
                  paymentSource === "MONEY_WALLET"
                    ? "bg-purple-700 text-white dark:bg-amber-500 dark:text-slate-950 font-black"
                    : "bg-surface-raised text-muted-foreground"
                }`}
              >
                {t("useCashBalance")}
              </button>
              {canUseBonus && (
                <button
                  type="button"
                  onClick={() => setPaymentSource("BONUS_CARTELA")}
                  className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold transition tabular-nums ${
                    paymentSource === "BONUS_CARTELA"
                      ? "bg-amber-500 text-slate-950 font-black"
                      : "bg-surface-raised text-muted-foreground"
                  }`}
                >
                  {t("useBonusCartela")} ({userWallet?.bonusCartelas})
                </button>
              )}
              {canUseBigTicket && (
                <button
                  type="button"
                  onClick={() => setPaymentSource("BIG_GAME_TICKET")}
                  className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold transition tabular-nums ${
                    paymentSource === "BIG_GAME_TICKET"
                      ? "bg-amber-500 text-slate-950 font-black"
                      : "bg-surface-raised text-muted-foreground"
                  }`}
                >
                  {t("useBigGameTicket")} ({userWallet?.bigGameTicketBalance})
                </button>
              )}
            </div>
          )}

          <CartelaReservationSheet
            reservation={activeReservation}
            entryFee={activeSession.entryFee}
            isConfirming={confirmReservationMutation.isPending}
            isCancelling={cancelReservationMutation.isPending}
            onConfirm={(resId) => {
              if (!sessionId) return;
              void confirmReservationMutation
                .mutateAsync({ reservationId: resId, sessionId })
                .then(() => {
                  setActiveReservation(null);
                  const okMsg = t("buySuccess");
                  toast.success(okMsg);
                })
                .catch((err) => {
                  const errMsg = err instanceof Error ? err.message : "Confirmation failed";
                  toast.error(errMsg);
                });
            }}
            onCancel={(resId) => {
              if (!sessionId) return;
              void cancelReservationMutation
                .mutateAsync({ reservationId: resId, sessionId })
                .finally(() => setActiveReservation(null));
            }}
          />

          <BulkRegistrationBar
            entryFee={paymentSource === "MONEY_WALLET" ? activeSession.entryFee : 0}
            userBalance={userWallet?.balance ?? 0}
            selectedCount={selectedPickerIds.size}
            onQuickPick={handleQuickPick}
            onFilterPick={handleFilterPick}
            onRegister={() => void handleRegisterSelected()}
            isRegistering={registerMutation.isPending}
          />

          <CartelaPickerGrid
            cartelas={pickerItems}
            selectedIds={selectedPickerIds}
            onToggleSelect={(id) => {
              const found = pickerItems.find((item) => item.id === id);
              if (selectedPickerIds.size === 0 && found && !found.isOwned && !found.isHeld) {
                handleTogglePickerSelect(id);
              } else {
                handleTogglePickerSelect(id);
              }
            }}
            isLoading={!availableData}
          />

          {selectedPickerIds.size === 1 && !activeReservation && (
            <button
              type="button"
              onClick={() => {
                const onlyId = Array.from(selectedPickerIds)[0];
                const item = pickerItems.find((p) => p.id === onlyId);
                if (item) void handleQuickReserveSingle(item.id, item.cartelaNumber);
              }}
              disabled={reserveMutation.isPending}
              className="w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-black text-amber-600 dark:text-amber-300"
            >
              ⏱ Hold Single Card #
              {pickerItems.find((p) => selectedPickerIds.has(p.id))?.cartelaNumber} for 10s
            </button>
          )}
        </div>
      )}

      {/* Recent Ball Strip */}
      {(phase === "liveWaitingFirstBall" ||
        phase === "liveCalling" ||
        phase === "winnerWindow" ||
        phase === "checking") && (
        <CalledBallStrip
          balls={liveState.calledBalls}
          onOpenBoard={() => setIsBoardOpen(true)}
        />
      )}

      {/* Near-Win Alert */}
      {oneAwayCount > 0 && !readyCartela && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-500/70 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-500 animate-pulse">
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

      {/* Claim Button */}
      {sessionId && myCartelas.length > 0 && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={readyCartela?.id}
          isEligible={Boolean(readyCartela)}
          disabled={phase === "registrationOpen" || phase === "preparingGame"}
        />
      )}

      {/* Player Cartelas */}
      {myCartelas.length > 0 && (
        <div className="pt-1">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              My Live Cartelas ({myCartelas.length})
            </h3>
            {myCartelas.length > 1 && (
              <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
                {(["smart", "lines", "manual"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      setSortMode(m);
                      localStorage.setItem("fb_cartela_sort_mode", m);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                      sortMode === m
                        ? "bg-purple-600 font-black text-white dark:bg-amber-500 dark:text-slate-950"
                        : "text-muted-foreground"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-3.5">
            {sortedCartelas.map(({ cartela, evalResult }) => (
              <div key={cartela.id} className="flex w-full justify-center">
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

      <CallerBoardModal
        isOpen={isBoardOpen}
        onClose={() => setIsBoardOpen(false)}
        calledNumbersSet={liveState.calledNumbersSet}
      />

      <WinnerDialog
        isOpen={winnerInfo.isOpen}
        onClose={() => {
          setWinnerInfo({ isOpen: false });
          setMarksMap({});
        }}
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
    </div>
  );
}

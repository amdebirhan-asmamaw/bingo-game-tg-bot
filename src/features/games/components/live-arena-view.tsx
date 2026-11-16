"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import {
  useCurrentOperations,
  CalledBallStrip,
  CallerBoardModal,
  WinnerDialog,
  gamesApi,
} from "@/features/games";
import {
  useMyCartelas,
  CartelaCard,
  evaluateCartelaPatterns,
  flattenCartelaMatrix,
} from "@/features/cartelas";
import { ClaimButton } from "@/features/claims";
import { useSocket } from "@/lib/socket/socket-provider";
import { soundEffects } from "@/lib/audio/sound-effects";
import { useCurrentUser } from "@/features/auth";
import { Link, useRouter } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import {
  enableClosingConfirmation,
  disableClosingConfirmation,
  useTelegramBackButton,
} from "@/lib/telegram/telegram-sdk";

interface CalledBall {
  number: number;
  letter: string;
  order: number;
}

interface LiveArenaViewProps {
  sessionIdProp?: string;
  showBackButton?: boolean;
}

export function LiveArenaView({ sessionIdProp, showBackButton = false }: LiveArenaViewProps) {
  const router = useRouter();
  const { data: operations } = useCurrentOperations();
  const { on, joinSession, leaveSession, isConnected } = useSocket();
  const { data: user } = useCurrentUser();

  // If sessionIdProp is provided, use that; otherwise fallback to active game from operations
  const activeSession =
    operations?.liveGame && operations.liveGame.id === sessionIdProp
      ? operations.liveGame
      : operations?.liveGame ||
        operations?.checkingGame ||
        operations?.registrationOpenGame ||
        null;

  const sessionId = sessionIdProp || activeSession?.id;

  const { data: myCartelas = [] } = useMyCartelas(sessionId);

  // Native Telegram Back Button support
  useTelegramBackButton(() => {
    router.replace("/");
  }, showBackButton);

  // Called balls state
  const [calledBalls, setCalledBalls] = useState<CalledBall[]>([]);
  const [isBoardOpen, setIsBoardOpen] = useState(false);

  // Winner dialog state
  const [winnerInfo, setWinnerInfo] = useState<{
    isOpen: boolean;
    name?: string;
    prize?: number;
    cartelaNumber?: number;
  }>({ isOpen: false });

  // Marks map per cartelaId: Map<cartelaId, Set<cellIndex>>
  const [marksMap, setMarksMap] = useState<Record<string, number[]>>({});

  const calledNumbersSet = useMemo(() => {
    return new Set(calledBalls.map((b) => b.number));
  }, [calledBalls]);

  // Snapshot Sync: Resiliently catch up with server called balls
  const syncSessionSnapshot = useCallback(async () => {
    if (!sessionId) return;
    try {
      const serverBalls = await gamesApi.getCalledNumbers(sessionId);
      if (Array.isArray(serverBalls)) {
        setCalledBalls(serverBalls);
      }
    } catch {
      // Session may just be spinning up
    }
  }, [sessionId]);

  // Sync snapshot on mount and whenever socket re-connects
  useEffect(() => {
    syncSessionSnapshot();
  }, [syncSessionSnapshot, isConnected]);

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

    // Socket listeners
    const unsubCalled = on("game:number_called", (payload: unknown) => {
      const p = payload as { number: number; letter: string; order?: number };
      const ball: CalledBall = {
        number: p.number,
        letter: p.letter,
        order: p.order ?? calledBalls.length + 1,
      };

      setCalledBalls((prev) => {
        if (prev.some((b) => b.number === ball.number)) return prev;
        return [...prev, ball];
      });

      soundEffects.announceBall(ball.letter, ball.number);
    });

    const unsubResolved = on("bingo:claim_resolved", (payload: unknown) => {
      const p = payload as { status: string; winnerName?: string; prizeAmount?: number };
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
  }, [sessionId, calledBalls.length, on, joinSession, leaveSession, activeSession?.prizePool]);

  // Auto-mark numbers on my cartelas if auto-mark enabled
  useEffect(() => {
    if (!user?.autoMarkEnabled) return;

    myCartelas.forEach((cartela) => {
      const cells = flattenCartelaMatrix(cartela.matrix);
      const newMarks: number[] = [];

      cells.forEach((num, idx) => {
        if (num !== null && calledNumbersSet.has(num)) {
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
  }, [calledNumbersSet, myCartelas, user?.autoMarkEnabled]);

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

  // Find if any cartela has a winning pattern (for client UX feedback only)
  const winningCartela = useMemo(() => {
    for (const c of myCartelas) {
      const marks = new Set(marksMap[c.id] || []);
      const evalResult = evaluateCartelaPatterns(marks);
      if (evalResult.hasWinningPattern) {
        return c;
      }
    }
    return null;
  }, [myCartelas, marksMap]);

  return (
    <div className="space-y-4">
      {/* Top Banner: Status & Prize */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3 backdrop-blur-md">
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Game #{activeSession?.gameNumber ?? "Live"}
          </span>
          <p className="text-sm font-black text-white">
            {activeSession?.status ?? "CONNECTING..."}
          </p>
        </div>

        <div className="text-right">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Prize Pool
          </span>
          <p className="text-base font-black text-amber-400">
            {(activeSession?.prizePool ?? 0).toLocaleString()} ETB
          </p>
        </div>
      </div>

      {/* Called Ball Strip */}
      <CalledBallStrip
        balls={calledBalls}
        onOpenBoard={() => setIsBoardOpen(true)}
      />

      {/* Claim Button */}
      {sessionId && (
        <ClaimButton
          sessionId={sessionId}
          eligibleCartelaId={winningCartela?.id}
          isEligible={Boolean(winningCartela)}
        />
      )}

      {/* Cartelas Carousel / List */}
      <div className="pt-2">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            My Cartelas ({myCartelas.length})
          </h3>
          {myCartelas.length === 0 && (
            <Link
              href="/cartelas"
              className="text-xs font-bold text-blue-400 hover:text-blue-300"
            >
              + Register Now
            </Link>
          )}
        </div>

        {myCartelas.length === 0 ? (
          <div className="flex h-52 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-6 text-center">
            <span className="text-3xl mb-2">🎟️</span>
            <p className="text-sm font-bold text-slate-300">No Cartelas Registered</p>
            <p className="mt-1 text-xs text-slate-500">
              Register cartelas to participate in this game round!
            </p>
            <Link
              href="/cartelas"
              className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/30 hover:bg-blue-500"
            >
              Select Cartelas
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            {myCartelas.map((cartela) => (
              <CartelaCard
                key={cartela.id}
                cartelaNumber={cartela.cartelaNumber}
                matrix={cartela.matrix}
                markedIndices={new Set(marksMap[cartela.id] || [])}
                calledNumbersSet={calledNumbersSet}
                onToggleMark={(idx) => handleToggleMark(cartela.id, idx)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Caller Board Modal */}
      <CallerBoardModal
        isOpen={isBoardOpen}
        onClose={() => setIsBoardOpen(false)}
        calledNumbersSet={calledNumbersSet}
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

"use client";

import { useEffect, useMemo, type Dispatch } from "react";
import type { CartelaPatternEvaluation } from "../cartela-pattern-evaluator";
import { isChainRoundArmed, patternUsesRoundBall, resolveChainRoundBaseline } from "../chain-round-armed";
import type { ChainRoundResult } from "../games.types";
import type { LiveGameAction, LiveGameState } from "../live-state-engine";
import type { CalledProgress } from "./use-arena-marks";

const ROUND_START_STORAGE_PREFIX = "fb_chain_round_start:";

function readRoundStart(key: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    const value = raw == null ? NaN : Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

function writeRoundStart(key: string, order: number): void {
  try {
    window.sessionStorage.setItem(key, String(order));
  } catch {
    // Storage unavailable: the in-memory value still applies for this visit.
  }
}

interface GateEntry {
  cartela: { id: string };
  evalResult: CartelaPatternEvaluation;
  progress: CalledProgress;
}

// "Not ready this round" copies, cached per source object: a stale card keeps the same
// object across balls, so its memoized item doesn't re-render for nothing.
const notReadyEval = new WeakMap<CartelaPatternEvaluation, CartelaPatternEvaluation>();
const notReadyProgress = new WeakMap<CalledProgress, CalledProgress>();

function withoutClaimReady(evalResult: CartelaPatternEvaluation): CartelaPatternEvaluation {
  let copy = notReadyEval.get(evalResult);
  if (!copy) {
    copy = { ...evalResult, isClaimReady: false };
    notReadyEval.set(evalResult, copy);
  }
  return copy;
}

function withoutCompletion(progress: CalledProgress): CalledProgress {
  let copy = notReadyProgress.get(progress);
  if (!copy) {
    copy = { ...progress, hasLocalPatternComplete: false, isClaimReady: false };
    notReadyProgress.set(progress, copy);
  }
  return copy;
}

interface ChainRoundGateInput<E extends GateEntry> {
  sessionId: string;
  isChainGame: boolean;
  currentRound: number;
  liveState: Pick<
    LiveGameState,
    "calledBalls" | "highestOrder" | "lastSyncAt" | "roundStartOrder" | "roundStartRound"
  >;
  dispatch: Dispatch<LiveGameAction>;
  /** Decided rounds (chain plan, else session `roundResults`). */
  roundResults: readonly Pick<ChainRoundResult, "roundIndex" | "winningBallNumber">[] | null | undefined;
  evaluations: E[];
  cellsById: ReadonlyMap<string, readonly (number | null)[]>;
}

/**
 * Chain rounds share one ball draw, so a new round's BINGO arms only after its first
 * new ball (mobile `isChainBingoArmedAfterNewBall`), and a card is only "ready" when
 * its pattern uses a ball of the current round. The round start survives reloads
 * (sessionStorage) and is frozen at the current ball when it can't be known.
 */
export function useChainRoundGate<E extends GateEntry>({
  sessionId,
  isChainGame,
  currentRound,
  liveState,
  dispatch,
  roundResults,
  evaluations,
  cellsById,
}: ChainRoundGateInput<E>): { roundArmed: boolean; entries: E[] } {
  const ballsLoaded = liveState.lastSyncAt > 0;
  const storageKey = `${ROUND_START_STORAGE_PREFIX}${sessionId}:${currentRound}`;
  const roundStartOrder =
    liveState.roundStartRound == null || liveState.roundStartRound === currentRound
      ? liveState.roundStartOrder
      : null;

  // Reload / missed boundary event: restore this round's start, else freeze it at the
  // current ball (BINGO waits for the next one rather than trusting old balls).
  useEffect(() => {
    if (!isChainGame || currentRound <= 1 || !ballsLoaded) return;
    if (liveState.roundStartRound === currentRound && liveState.roundStartOrder != null) {
      writeRoundStart(storageKey, liveState.roundStartOrder);
      return;
    }
    dispatch({
      type: "SEED_ROUND_START",
      round: currentRound,
      order: readRoundStart(storageKey) ?? liveState.highestOrder,
    });
  }, [
    isChainGame,
    currentRound,
    ballsLoaded,
    liveState.roundStartRound,
    liveState.roundStartOrder,
    liveState.highestOrder,
    storageKey,
    dispatch,
  ]);

  const roundArmed = isChainRoundArmed({
    isChainGame,
    roundIndex: currentRound,
    roundResults,
    calledBalls: liveState.calledBalls,
    roundStartOrder,
  });

  /** Numbers drawn in the current chain round (null outside chain rounds ≥ 2). */
  const roundNumbers = useMemo(() => {
    if (!isChainGame || currentRound <= 1) return null;
    const baseline = resolveChainRoundBaseline({
      roundIndex: currentRound,
      roundResults,
      calledBalls: liveState.calledBalls,
      roundStartOrder,
    });
    if (baseline == null) return null;
    return new Set(liveState.calledBalls.filter((b) => b.order > baseline).map((b) => b.number));
  }, [isChainGame, currentRound, roundResults, liveState.calledBalls, roundStartOrder]);

  // A pattern completed only by earlier rounds' balls can't win this round: don't light
  // BINGO for it (the server would reject it as a late claim and block the card).
  const entries = useMemo(() => {
    if (!roundNumbers) return evaluations;
    return evaluations.map((entry) => {
      const cells = cellsById.get(entry.cartela.id) ?? [];
      const staleDab =
        entry.evalResult.isClaimReady &&
        !patternUsesRoundBall(entry.evalResult.completedPatternCells, cells, roundNumbers);
      const staleCalled =
        entry.progress.hasLocalPatternComplete &&
        !patternUsesRoundBall(entry.progress.completedPatternCells, cells, roundNumbers);
      if (!staleDab && !staleCalled) return entry;
      return {
        ...entry,
        evalResult: staleDab ? withoutClaimReady(entry.evalResult) : entry.evalResult,
        progress: staleCalled ? withoutCompletion(entry.progress) : entry.progress,
      };
    });
  }, [evaluations, cellsById, roundNumbers]);

  return { roundArmed, entries };
}

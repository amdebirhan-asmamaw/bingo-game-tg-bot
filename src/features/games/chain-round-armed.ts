import type { ChainRoundResult } from "./games.types";
import type { CalledBall } from "./live-state-engine";

export interface ChainRoundArmedInput {
  isChainGame: boolean | null | undefined;
  /** 1-based round currently being played. */
  roundIndex: number | null | undefined;
  /** Decided rounds (session detail `roundResults` or `/chain-rounds`). */
  roundResults: readonly Pick<ChainRoundResult, "roundIndex" | "winningBallNumber">[] | null | undefined;
  calledBalls: readonly Pick<CalledBall, "number" | "order">[];
  /** Highest ball order seen when the last round boundary event arrived (fallback). */
  roundStartOrder: number | null | undefined;
}

/**
 * Chain games play every round in one session, so called balls carry over. A
 * round's BINGO only arms once a new ball is drawn after the previous round's
 * winning ball (mobile `isChainBingoArmedAfterNewBall`). Round 1 and non-chain
 * games are always armed. When nothing can be decided, claims stay allowed —
 * the server remains the final judge.
 */
export function isChainRoundArmed({
  isChainGame,
  roundIndex,
  roundResults,
  calledBalls,
  roundStartOrder,
}: ChainRoundArmedInput): boolean {
  if (!isChainGame) return true;
  const round = roundIndex ?? 1;
  if (round <= 1) return true;

  const maxOrder = calledBalls.reduce((max, b) => Math.max(max, b.order), 0);
  const previous = roundResults?.find((r) => r.roundIndex === round - 1);
  const winningNumber = previous?.winningBallNumber;
  if (winningNumber != null) {
    const winningBall = calledBalls.find((b) => b.number === winningNumber);
    if (winningBall) return maxOrder > winningBall.order;
  }
  if (roundStartOrder != null && roundStartOrder > 0) return maxOrder > roundStartOrder;
  return true;
}

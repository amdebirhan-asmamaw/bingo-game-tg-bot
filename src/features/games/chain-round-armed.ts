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
 * Order of the last ball that belongs to the previous chain round: its winning ball
 * when known (and loaded), else the order recorded at the round boundary. Null when
 * it cannot be determined yet.
 */
export function resolveChainRoundBaseline({
  roundIndex,
  roundResults,
  calledBalls,
  roundStartOrder,
}: Omit<ChainRoundArmedInput, "isChainGame">): number | null {
  const round = roundIndex ?? 1;
  const previous = roundResults?.find((r) => r.roundIndex === round - 1);
  const winningNumber = previous?.winningBallNumber;
  if (winningNumber != null) {
    const winningBall = calledBalls.find((b) => b.number === winningNumber);
    if (winningBall) return winningBall.order;
  }
  if (roundStartOrder != null && roundStartOrder > 0) return roundStartOrder;
  return null;
}

/**
 * Chain games play every round in one session, so called balls carry over. A
 * round's BINGO only arms once a new ball is drawn after the previous round's
 * winning ball (mobile `isChainBingoArmedAfterNewBall`). Round 1 and non-chain
 * games are always armed. When the round start can't be determined (reload, data
 * still loading) BINGO stays off: a claim on the previous round's ball would be a
 * false claim.
 */
export function isChainRoundArmed(input: ChainRoundArmedInput): boolean {
  if (!input.isChainGame) return true;
  if ((input.roundIndex ?? 1) <= 1) return true;
  const baseline = resolveChainRoundBaseline(input);
  if (baseline == null) return false;
  const maxOrder = input.calledBalls.reduce((max, b) => Math.max(max, b.order), 0);
  return maxOrder > baseline;
}

/**
 * True when a completed pattern uses at least one ball drawn in the current round.
 * A pattern finished only by earlier rounds' balls can't win this round.
 */
export function patternUsesRoundBall(
  completedCellIndices: readonly number[],
  cardCells: readonly (number | null)[],
  roundNumbers: ReadonlySet<number>,
): boolean {
  return completedCellIndices.some((idx) => {
    const n = cardCells[idx];
    return n != null && roundNumbers.has(n);
  });
}

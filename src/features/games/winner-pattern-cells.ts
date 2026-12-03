import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { evaluateCartelaRule } from "./cartela-pattern-evaluator";
import type { SessionWinnerResult } from "./games.types";

export interface WinnerPatternContext {
  /** Rule of the round this card won (chain rounds each have their own). */
  ruleKey?: string | null;
  /** Called balls of the session; only those up to the winning ball are used. */
  calledBalls?: readonly { number: number; order: number }[] | null;
  /** Fallback winning ball number for older/cached rounds lacking `lastCalledNumber`. */
  winningBallNumber?: number | null;
}

/**
 * Cells to paint green on a winning card. A winner must never be shown without its
 * pattern, so when the server sends no pattern cells this falls back to the pattern's
 * numbers, then to evaluating the round's rule against the balls called up to (and
 * including) the winning ball.
 */
export function resolveWinnerPatternCells(
  result: Pick<SessionWinnerResult, "matrix" | "winningCellIndices" | "patternNumbers" | "lastCalledNumber" | "cartelaId">,
  context: WinnerPatternContext = {},
): number[] {
  if (result.winningCellIndices.length > 0) return result.winningCellIndices;
  const cells = flattenCartelaMatrix(result.matrix);

  if (result.patternNumbers?.length) {
    const numbers = new Set(result.patternNumbers);
    const indices = cells.flatMap((n, idx) => (n != null && numbers.has(n) ? [idx] : []));
    if (indices.length > 0) return indices;
  }

  const balls = context.calledBalls;
  if (!context.ruleKey || !balls?.length) return [];
  const orderedBalls = [...balls].sort((a, b) => a.order - b.order);
  const winningNumber = result.lastCalledNumber?.number ?? context.winningBallNumber ?? null;
  const winningOrder =
    winningNumber != null ? orderedBalls.find((b) => b.number === winningNumber)?.order : undefined;
  const called = new Set(
    orderedBalls.filter((b) => winningOrder == null || b.order <= winningOrder).map((b) => b.number),
  );
  const marked = new Set<number>([FREE_CELL_INDEX]);
  cells.forEach((n, idx) => {
    if (n != null && called.has(n)) marked.add(idx);
  });
  const evaluation = evaluateCartelaRule(result.cartelaId, marked, context.ruleKey);
  return evaluation.hasLocalPatternComplete ? evaluation.completedPatternCells : [];
}

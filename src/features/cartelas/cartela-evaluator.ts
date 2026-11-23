/**
 * 5x5 cartela geometry helpers.
 *
 * Cell index: row * 5 + col (0..24); the centre (index 12) is the FREE cell.
 * Pattern evaluation for the active game rule lives in
 * `features/games/cartela-pattern-evaluator.ts` (`evaluateCartelaRule`) — the single
 * client-side hint used by both the card and the claim button. The server is the
 * only authority on wins.
 */

export const FREE_CELL_INDEX = 12;

/** Maps 5 columns × 5 rows into a flat 25-cell array (FREE → null). */
export function flattenCartelaMatrix(columns: number[][]): (number | null)[] {
  const cells: (number | null)[] = new Array(25).fill(null);
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 5; row++) {
      const index = row * 5 + col;
      if (index === FREE_CELL_INDEX) continue;
      const value = columns[col]?.[row];
      cells[index] = typeof value === "number" && value > 0 ? value : null;
    }
  }
  return cells;
}

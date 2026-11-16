/**
 * 5x5 Bingo Cartela Pattern Evaluator (CLIENT-SIDE UX HINT ONLY)
 *
 * IMPORTANT ARCHITECTURAL INVARIANT:
 * This client-side evaluator is strictly for UX purposes:
 * - Enabling/bouncing the "BINGO!" claim button when a winning line is formed
 * - Highlighting potential winning lines and near-wins visually on the board
 *
 * The client NEVER asserts an authoritative win or sends winning flags to the API.
 * The NestJS/Express backend maintains authoritative game state, verifies actual called balls,
 * and re-validates any claim before granting a prize.
 *
 * Cell index: row * 5 + col (0 to 24)
 * Center Free Cell: index 12 (row 2, col 2)
 */

export const FREE_CELL_INDEX = 12;

// 5 Horizontal rows
const ROWS = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
];

// 5 Vertical columns
const COLUMNS = [
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
];

// 2 Diagonals
const DIAGONALS = [
  [0, 6, 12, 18, 24], // top-left to bottom-right
  [4, 8, 12, 16, 20], // top-right to bottom-left
];

// 4 Corners
const FOUR_CORNERS = [0, 4, 20, 24];

export interface PatternEvaluationResult {
  hasWinningPattern: boolean;
  winningLines: number[][];
  winningCells: Set<number>;
  completedLinesCount: number;
}

/**
 * Checks if a set of marked indices contains any valid Bingo winning configuration
 */
export function evaluateCartelaPatterns(markedIndices: Set<number>): PatternEvaluationResult {
  const winningLines: number[][] = [];
  const winningCells = new Set<number>();

  // Always consider center free space as marked
  const effectiveMarks = new Set(markedIndices);
  effectiveMarks.add(FREE_CELL_INDEX);

  // Check horizontal rows
  for (const row of ROWS) {
    if (row.every((idx) => effectiveMarks.has(idx))) {
      winningLines.push(row);
      row.forEach((idx) => winningCells.add(idx));
    }
  }

  // Check vertical columns
  for (const col of COLUMNS) {
    if (col.every((idx) => effectiveMarks.has(idx))) {
      winningLines.push(col);
      col.forEach((idx) => winningCells.add(idx));
    }
  }

  // Check diagonals
  for (const diag of DIAGONALS) {
    if (diag.every((idx) => effectiveMarks.has(idx))) {
      winningLines.push(diag);
      diag.forEach((idx) => winningCells.add(idx));
    }
  }

  // Check 4 corners
  if (FOUR_CORNERS.every((idx) => effectiveMarks.has(idx))) {
    winningLines.push(FOUR_CORNERS);
    FOUR_CORNERS.forEach((idx) => winningCells.add(idx));
  }

  return {
    hasWinningPattern: winningLines.length > 0,
    winningLines,
    winningCells,
    completedLinesCount: winningLines.length,
  };
}

/**
 * Maps a 2D matrix of numbers [columns][rows] into a flat 25-element array
 */
export function flattenCartelaMatrix(columns: number[][]): (number | null)[] {
  const cells: (number | null)[] = new Array(25).fill(null);

  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 5; row++) {
      const index = row * 5 + col;
      if (index === FREE_CELL_INDEX) {
        cells[index] = null; // Free space
      } else {
        const colArray = columns[col] || [];
        cells[index] = colArray[row] ?? null;
      }
    }
  }

  return cells;
}

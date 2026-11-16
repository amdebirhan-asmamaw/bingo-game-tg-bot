/**
 * Pattern-Agnostic Bingo Cartela Evaluator
 * Ported from Flutter mobile app's cartela_marked_pattern_evaluator.dart
 *
 * Evaluates target game rules (Classic Lines, Two Lines, Full House, Big Shapes)
 * and returns precise missing cell counts, near-win (1-away) cell indices,
 * completed winning lines, and smart sort scores.
 *
 * Note: Center Free space (index 12) is permanently marked.
 * This client evaluation is strictly for UX hints, animations, and button readiness;
 * the server independently validates every claim against actual called balls.
 */

export const FREE_CELL_INDEX = 12; // Row 2, Col 2 (0-indexed)

// 5 Horizontal rows
const ROWS: number[][] = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
];

// 5 Vertical columns
const COLUMNS: number[][] = [
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
];

// 2 Diagonals
const DIAGONALS: number[][] = [
  [0, 6, 12, 18, 24], // Top-left to bottom-right
  [4, 8, 12, 16, 20], // Top-right to bottom-left
];

// 4 Corners
const FOUR_CORNERS: number[] = [0, 4, 20, 24];

// Big Shapes & Extended Patterns
const SHAPE_LETTER_X: number[] = [0, 6, 12, 18, 24, 4, 8, 16, 20];
const SHAPE_PLUS: number[] = [10, 11, 12, 13, 14, 2, 7, 17, 22];
const SHAPE_FRAME: number[] = [
  0, 1, 2, 3, 4,
  5, 9,
  10, 14,
  15, 19,
  20, 21, 22, 23, 24,
];
const SHAPE_DIAMOND: number[] = [2, 6, 8, 10, 14, 16, 18, 22];

// All classic single lines (rows, columns, diagonals, four corners)
const ALL_CLASSIC_LINES: number[][] = [
  ...ROWS,
  ...COLUMNS,
  ...DIAGONALS,
  FOUR_CORNERS,
];

export type GameRuleType =
  | "ANY_LINE"
  | "TWO_LINES"
  | "THREE_LINES"
  | "FULL_HOUSE"
  | "LETTER_X"
  | "PLUS_SIGN"
  | "FRAME"
  | "DIAMOND"
  | "POSTAGE_STAMP";

export interface PatternEvaluationResult {
  cartelaId: string;
  isClaimReady: boolean;
  missingCellCount: number;
  isOneAway: boolean;
  oneAwayCellIndexes: Set<number>;
  completedPatternCells: Set<number>;
  completedLines: number[][];
  completedClassicLineCount: number;
  sortScore: number;
}

/**
 * Normalizes marked cell indices to ensure the Center FREE space is always included
 */
function normalizeMarkedIndices(marked: Set<number>): Set<number> {
  const norm = new Set(marked);
  norm.add(FREE_CELL_INDEX);
  return norm;
}

/**
 * Evaluates a cartela against a specified game rule and returns pattern completion status
 */
export function evaluateCartelaRule(
  cartelaId: string,
  markedIndices: Set<number>,
  rule: GameRuleType = "ANY_LINE",
): PatternEvaluationResult {
  const marked = normalizeMarkedIndices(markedIndices);

  // Check classic completed lines
  const completedLines: number[][] = [];
  const lineMissingCounts: Array<{ line: number[]; missing: number[]; missingCount: number }> = [];

  for (const line of ALL_CLASSIC_LINES) {
    const missing = line.filter((idx) => !marked.has(idx));
    if (missing.length === 0) {
      completedLines.push(line);
    }
    lineMissingCounts.push({ line, missing, missingCount: missing.length });
  }

  // Sort candidate lines by fewest missing cells
  lineMissingCounts.sort((a, b) => a.missingCount - b.missingCount);

  let isClaimReady = false;
  let missingCellCount = 999;
  const oneAwayCellIndexes = new Set<number>();
  const completedPatternCells = new Set<number>();

  switch (rule) {
    case "ANY_LINE": {
      isClaimReady = completedLines.length >= 1;
      missingCellCount = lineMissingCounts[0]?.missingCount ?? 5;

      if (missingCellCount === 1) {
        for (const item of lineMissingCounts) {
          if (item.missingCount === 1) {
            item.missing.forEach((idx) => oneAwayCellIndexes.add(idx));
          }
        }
      }
      if (isClaimReady) {
        completedLines.forEach((l) => l.forEach((idx) => completedPatternCells.add(idx)));
      }
      break;
    }

    case "TWO_LINES": {
      isClaimReady = completedLines.length >= 2;
      if (isClaimReady) {
        missingCellCount = 0;
        completedLines.forEach((l) => l.forEach((idx) => completedPatternCells.add(idx)));
      } else if (completedLines.length === 1) {
        // Need 1 more line
        const remainingLines = lineMissingCounts.filter((l) => l.missingCount > 0);
        missingCellCount = remainingLines[0]?.missingCount ?? 5;
        if (missingCellCount === 1) {
          remainingLines
            .filter((l) => l.missingCount === 1)
            .forEach((l) => l.missing.forEach((idx) => oneAwayCellIndexes.add(idx)));
        }
      } else {
        // Need 2 lines
        const first = lineMissingCounts[0]?.missingCount ?? 5;
        const second = lineMissingCounts[1]?.missingCount ?? 5;
        missingCellCount = first + second;
      }
      break;
    }

    case "THREE_LINES": {
      isClaimReady = completedLines.length >= 3;
      if (isClaimReady) {
        missingCellCount = 0;
        completedLines.forEach((l) => l.forEach((idx) => completedPatternCells.add(idx)));
      } else {
        const remainingNeeded = Math.max(0, 3 - completedLines.length);
        const uncompleted = lineMissingCounts.filter((l) => l.missingCount > 0);
        missingCellCount = uncompleted
          .slice(0, remainingNeeded)
          .reduce((sum, item) => sum + item.missingCount, 0);
        if (missingCellCount === 1) {
          uncompleted[0]?.missing.forEach((idx) => oneAwayCellIndexes.add(idx));
        }
      }
      break;
    }

    case "FULL_HOUSE": {
      const allCells = Array.from({ length: 25 }, (_, i) => i);
      const missing = allCells.filter((idx) => !marked.has(idx));
      missingCellCount = missing.length;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        oneAwayCellIndexes.add(missing[0]);
      }
      if (isClaimReady) {
        allCells.forEach((idx) => completedPatternCells.add(idx));
      }
      break;
    }

    case "LETTER_X": {
      const missing = SHAPE_LETTER_X.filter((idx) => !marked.has(idx));
      missingCellCount = missing.length;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        oneAwayCellIndexes.add(missing[0]);
      }
      if (isClaimReady) {
        SHAPE_LETTER_X.forEach((idx) => completedPatternCells.add(idx));
      }
      break;
    }

    case "PLUS_SIGN": {
      const missing = SHAPE_PLUS.filter((idx) => !marked.has(idx));
      missingCellCount = missing.length;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        oneAwayCellIndexes.add(missing[0]);
      }
      if (isClaimReady) {
        SHAPE_PLUS.forEach((idx) => completedPatternCells.add(idx));
      }
      break;
    }

    case "FRAME": {
      const missing = SHAPE_FRAME.filter((idx) => !marked.has(idx));
      missingCellCount = missing.length;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        oneAwayCellIndexes.add(missing[0]);
      }
      if (isClaimReady) {
        SHAPE_FRAME.forEach((idx) => completedPatternCells.add(idx));
      }
      break;
    }

    case "DIAMOND": {
      const missing = SHAPE_DIAMOND.filter((idx) => !marked.has(idx));
      missingCellCount = missing.length;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        oneAwayCellIndexes.add(missing[0]);
      }
      if (isClaimReady) {
        SHAPE_DIAMOND.forEach((idx) => completedPatternCells.add(idx));
      }
      break;
    }

    case "POSTAGE_STAMP": {
      // Any 2x2 block in the 4 corners:
      // Top-Left: [0, 1, 5, 6]
      // Top-Right: [3, 4, 8, 9]
      // Bottom-Left: [15, 16, 20, 21]
      // Bottom-Right: [18, 19, 23, 24]
      const blocks = [
        [0, 1, 5, 6],
        [3, 4, 8, 9],
        [15, 16, 20, 21],
        [18, 19, 23, 24],
      ];
      const blockMissing = blocks.map((b) => ({
        block: b,
        missing: b.filter((idx) => !marked.has(idx)),
      }));
      blockMissing.sort((a, b) => a.missing.length - b.missing.length);
      missingCellCount = blockMissing[0]?.missing.length ?? 4;
      isClaimReady = missingCellCount === 0;
      if (missingCellCount === 1) {
        blockMissing
          .filter((b) => b.missing.length === 1)
          .forEach((b) => b.missing.forEach((idx) => oneAwayCellIndexes.add(idx)));
      }
      if (isClaimReady) {
        blockMissing
          .filter((b) => b.missing.length === 0)
          .forEach((b) => b.block.forEach((idx) => completedPatternCells.add(idx)));
      }
      break;
    }
  }

  const isOneAway = missingCellCount === 1;

  // Smart Sort Score: Cards with 0 missing rank highest (1000), 1 missing (500), then fewer missing = higher score
  const sortScore = isClaimReady
    ? 1000 + completedLines.length * 10
    : isOneAway
      ? 500
      : Math.max(0, 100 - missingCellCount * 10 + marked.size);

  return {
    cartelaId,
    isClaimReady,
    missingCellCount,
    isOneAway,
    oneAwayCellIndexes,
    completedPatternCells,
    completedLines,
    completedClassicLineCount: completedLines.length,
    sortScore,
  };
}

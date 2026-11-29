import type { CompletedPatternShape } from "../games.types";

export interface PatternBlockBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export interface CartelaPatternOverlay {
  lines: number[][];
  squares: PatternBlockBounds[];
  shapePolylines: number[][];
  cornerHighlightCells: number[];
}

export const EMPTY_PATTERN_OVERLAY: CartelaPatternOverlay = {
  lines: [],
  squares: [],
  shapePolylines: [],
  cornerHighlightCells: [],
};

const FOUR_CORNERS = [0, 4, 20, 24];
const MAIN_DIAG = [0, 6, 12, 18, 24];
const ANTI_DIAG = [4, 8, 12, 16, 20];
const CENTER_ROW = [10, 11, 12, 13, 14];
const CENTER_COL = [2, 7, 12, 17, 22];

function boundsOf(cells: ReadonlySet<number>): PatternBlockBounds {
  let minRow = 4;
  let maxRow = 0;
  let minCol = 4;
  let maxCol = 0;
  for (const idx of cells) {
    const r = Math.floor(idx / 5);
    const c = idx % 5;
    if (r < minRow) minRow = r;
    if (r > maxRow) maxRow = r;
    if (c < minCol) minCol = c;
    if (c > maxCol) maxCol = c;
  }
  return { minRow, maxRow, minCol, maxCol };
}

function isFullRectangle(cells: ReadonlySet<number>, bounds: PatternBlockBounds): boolean {
  const height = bounds.maxRow - bounds.minRow + 1;
  const width = bounds.maxCol - bounds.minCol + 1;
  if (height * width !== cells.size) return false;
  for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
    for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
      if (!cells.has(r * 5 + c)) return false;
    }
  }
  return true;
}

function isSquare2x2(cells: ReadonlySet<number>): PatternBlockBounds | null {
  if (cells.size !== 4) return null;
  const b = boundsOf(cells);
  if (b.maxRow - b.minRow !== 1 || b.maxCol - b.minCol !== 1) return null;
  return isFullRectangle(cells, b) ? b : null;
}

function isRectangle2x3(cells: ReadonlySet<number>): PatternBlockBounds | null {
  if (cells.size !== 6) return null;
  const b = boundsOf(cells);
  const h = b.maxRow - b.minRow + 1;
  const w = b.maxCol - b.minCol + 1;
  if (!((h === 2 && w === 3) || (h === 3 && w === 2))) return null;
  return isFullRectangle(cells, b) ? b : null;
}

function orderedLineCells(cells: ReadonlySet<number>): number[] | null {
  if (cells.size !== 5) return null;
  for (let r = 0; r < 5; r++) {
    const line = [r * 5, r * 5 + 1, r * 5 + 2, r * 5 + 3, r * 5 + 4];
    if (line.every((c) => cells.has(c))) return line;
  }
  for (let c = 0; c < 5; c++) {
    const line = [c, 5 + c, 10 + c, 15 + c, 20 + c];
    if (line.every((idx) => cells.has(idx))) return line;
  }
  if (MAIN_DIAG.every((idx) => cells.has(idx))) return MAIN_DIAG;
  if (ANTI_DIAG.every((idx) => cells.has(idx))) return ANTI_DIAG;
  return null;
}

function hasCell(cells: ReadonlySet<number>, row: number, col: number): boolean {
  return row >= 0 && row < 5 && col >= 0 && col < 5 && cells.has(row * 5 + col);
}

function smallCrossPolylines(cells: ReadonlySet<number>): number[][] {
  if (cells.size !== 5) return [];
  for (const center of cells) {
    const r = Math.floor(center / 5);
    const c = center % 5;
    if (hasCell(cells, r - 1, c) && hasCell(cells, r + 1, c) && hasCell(cells, r, c - 1) && hasCell(cells, r, c + 1)) {
      return [
        [r * 5 + c - 1, r * 5 + c + 1],
        [(r - 1) * 5 + c, (r + 1) * 5 + c],
      ];
    }
  }
  return [];
}

function smallTPolylines(cells: ReadonlySet<number>): number[][] {
  if (cells.size !== 5) return [];
  for (const junction of cells) {
    const r = Math.floor(junction / 5);
    const c = junction % 5;
    if (hasCell(cells, r, c - 1) && hasCell(cells, r, c + 1)) {
      for (const step of [1, -1]) {
        if (hasCell(cells, r + step, c) && hasCell(cells, r + step * 2, c)) {
          return [
            [r * 5 + c - 1, r * 5 + c + 1],
            [junction, (r + step * 2) * 5 + c],
          ];
        }
      }
    }
    if (hasCell(cells, r - 1, c) && hasCell(cells, r + 1, c)) {
      for (const step of [1, -1]) {
        if (hasCell(cells, r, c + step) && hasCell(cells, r, c + step * 2)) {
          return [
            [(r - 1) * 5 + c, (r + 1) * 5 + c],
            [junction, r * 5 + c + step * 2],
          ];
        }
      }
    }
  }
  return [];
}

function rightTrianglePolylines(cells: ReadonlySet<number>): number[][] {
  if (cells.size !== 6 && cells.size !== 10) return [];
  const b = boundsOf(cells);
  const size = b.maxRow - b.minRow + 1;
  if (size !== b.maxCol - b.minCol + 1 || cells.size !== (size * (size + 1)) / 2) return [];

  const rowFull = (r: number) => {
    for (let c = b.minCol; c <= b.maxCol; c++) if (!cells.has(r * 5 + c)) return false;
    return true;
  };
  const colFull = (c: number) => {
    for (let r = b.minRow; r <= b.maxRow; r++) if (!cells.has(r * 5 + c)) return false;
    return true;
  };
  const anchorRow = rowFull(b.minRow) ? b.minRow : rowFull(b.maxRow) ? b.maxRow : -1;
  const anchorCol = colFull(b.minCol) ? b.minCol : colFull(b.maxCol) ? b.maxCol : -1;
  if (anchorRow < 0 || anchorCol < 0) return [];

  const farRow = anchorRow === b.minRow ? b.maxRow : b.minRow;
  const farCol = anchorCol === b.minCol ? b.maxCol : b.minCol;
  return [[anchorRow * 5 + anchorCol, anchorRow * 5 + farCol, farRow * 5 + anchorCol, anchorRow * 5 + anchorCol]];
}

const FIXED_SHAPE_POLYLINES: Array<{ cells: number[]; polylines: number[][] }> = [
  // Big L (4 orientations)
  { cells: [0, 5, 10, 15, 20, 21, 22, 23, 24], polylines: [[0, 20, 24]] },
  { cells: [4, 9, 14, 19, 24, 23, 22, 21, 20], polylines: [[4, 24, 20]] },
  { cells: [0, 5, 10, 15, 20, 1, 2, 3, 4], polylines: [[20, 0, 4]] },
  { cells: [4, 9, 14, 19, 24, 3, 2, 1, 0], polylines: [[24, 4, 0]] },
  // Big T (4 orientations)
  { cells: [0, 1, 2, 3, 4, 7, 12, 17, 22], polylines: [[0, 4], [2, 22]] },
  { cells: [20, 21, 22, 23, 24, 17, 12, 7, 2], polylines: [[20, 24], [22, 2]] },
  { cells: [0, 5, 10, 15, 20, 11, 12, 13, 14], polylines: [[0, 20], [10, 14]] },
  { cells: [4, 9, 14, 19, 24, 13, 12, 11, 10], polylines: [[4, 24], [14, 10]] },
  // Big H (2 orientations)
  { cells: [0, 5, 10, 15, 20, 4, 9, 14, 19, 24, 11, 12, 13], polylines: [[0, 20], [4, 24], [10, 14]] },
  { cells: [0, 1, 2, 3, 4, 20, 21, 22, 23, 24, 7, 12, 17], polylines: [[0, 4], [20, 24], [2, 22]] },
  // Big N / Z
  { cells: [0, 5, 10, 15, 20, 6, 12, 18, 4, 9, 14, 19, 24], polylines: [[20, 0, 24, 4]] },
  { cells: [0, 1, 2, 3, 4, 8, 12, 16, 20, 21, 22, 23, 24], polylines: [[0, 4, 20, 24]] },
  // Big M / W
  { cells: [0, 5, 10, 15, 20, 6, 12, 8, 4, 9, 14, 19, 24], polylines: [[20, 0, 12, 4, 24]] },
  { cells: [0, 5, 10, 15, 20, 16, 12, 18, 4, 9, 14, 19, 24], polylines: [[0, 20, 12, 24, 4]] },
  { cells: [0, 1, 2, 3, 4, 8, 12, 18, 20, 21, 22, 23, 24], polylines: [[0, 4, 12, 24, 20]] },
  { cells: [0, 1, 2, 3, 4, 6, 12, 16, 20, 21, 22, 23, 24], polylines: [[4, 0, 12, 20, 24]] },
  // Big Cross
  { cells: [2, 7, 10, 11, 12, 13, 14, 17, 22], polylines: [[10, 14], [2, 22]] },
];

function matchFixedShape(cells: ReadonlySet<number>): number[][] | null {
  for (const shape of FIXED_SHAPE_POLYLINES) {
    if (shape.cells.length === cells.size && shape.cells.every((c) => cells.has(c))) {
      return shape.polylines;
    }
  }
  return null;
}

function classifySinglePattern(patternId: string, cellIndices: readonly number[]): CartelaPatternOverlay {
  const cells = new Set(cellIndices);
  if (cells.size === 0) return EMPTY_PATTERN_OVERLAY;

  if (patternId === "four_corners" || patternId === "four_corners_1" || (cells.size === 4 && FOUR_CORNERS.every((c) => cells.has(c)))) {
    return { ...EMPTY_PATTERN_OVERLAY, cornerHighlightCells: FOUR_CORNERS };
  }
  if (patternId === "big_cross") {
    return { ...EMPTY_PATTERN_OVERLAY, lines: [CENTER_ROW, CENTER_COL] };
  }
  if (cells.size === 1) {
    return { ...EMPTY_PATTERN_OVERLAY, cornerHighlightCells: [...cells] };
  }

  const sq = isSquare2x2(cells);
  if (sq) return { ...EMPTY_PATTERN_OVERLAY, squares: [sq] };

  const line = orderedLineCells(cells);
  if (line) return { ...EMPTY_PATTERN_OVERLAY, lines: [line] };

  const fixed = matchFixedShape(cells);
  if (fixed) return { ...EMPTY_PATTERN_OVERLAY, shapePolylines: fixed };

  const rect = isRectangle2x3(cells);
  if (rect) return { ...EMPTY_PATTERN_OVERLAY, squares: [rect] };

  const smT = smallTPolylines(cells);
  if (smT.length > 0) return { ...EMPTY_PATTERN_OVERLAY, shapePolylines: smT };

  const smCross = smallCrossPolylines(cells);
  if (smCross.length > 0) return { ...EMPTY_PATTERN_OVERLAY, shapePolylines: smCross };

  const tri = rightTrianglePolylines(cells);
  if (tri.length > 0) return { ...EMPTY_PATTERN_OVERLAY, shapePolylines: tri };

  return EMPTY_PATTERN_OVERLAY;
}

/**
 * Classifies backend `completedPatterns` (or fallback winning cells) into drawable
 * SVG lines, block outlines, shape polylines, and corner highlights matching
 * mobile's `CartelaPatternProgressOverlay`.
 */
export function buildCartelaPatternOverlay(
  completedPatterns: readonly CompletedPatternShape[] | undefined,
  fallbackCells: readonly number[] = [],
): CartelaPatternOverlay {
  if (completedPatterns && completedPatterns.length > 0) {
    const lines: number[][] = [];
    const squares: PatternBlockBounds[] = [];
    const shapePolylines: number[][] = [];
    const cornerSet = new Set<number>();

    for (const pattern of completedPatterns) {
      const patternId = (pattern.key ?? pattern.type ?? "").trim().toLowerCase();
      const part = classifySinglePattern(patternId, pattern.cellIndices);
      lines.push(...part.lines);
      squares.push(...part.squares);
      shapePolylines.push(...part.shapePolylines);
      part.cornerHighlightCells.forEach((c) => cornerSet.add(c));
    }

    return {
      lines,
      squares,
      shapePolylines,
      cornerHighlightCells: [...cornerSet],
    };
  }

  if (fallbackCells.length === 0) return EMPTY_PATTERN_OVERLAY;

  const single = classifySinglePattern("", fallbackCells);
  if (
    single.lines.length > 0 ||
    single.squares.length > 0 ||
    single.shapePolylines.length > 0 ||
    single.cornerHighlightCells.length > 0
  ) {
    return single;
  }

  // Multi-line fallback when only a union of cells was provided.
  const cellSet = new Set(fallbackCells);
  const lines: number[][] = [];
  for (let r = 0; r < 5; r++) {
    const row = [r * 5, r * 5 + 1, r * 5 + 2, r * 5 + 3, r * 5 + 4];
    if (row.every((c) => cellSet.has(c))) lines.push(row);
  }
  for (let c = 0; c < 5; c++) {
    const col = [c, 5 + c, 10 + c, 15 + c, 20 + c];
    if (col.every((idx) => cellSet.has(idx))) lines.push(col);
  }
  if (MAIN_DIAG.every((idx) => cellSet.has(idx))) lines.push(MAIN_DIAG);
  if (ANTI_DIAG.every((idx) => cellSet.has(idx))) lines.push(ANTI_DIAG);

  return { ...EMPTY_PATTERN_OVERLAY, lines };
}

export function isPatternOverlayEmpty(overlay: CartelaPatternOverlay): boolean {
  return (
    overlay.lines.length === 0 &&
    overlay.squares.length === 0 &&
    overlay.shapePolylines.length === 0 &&
    overlay.cornerHighlightCells.length === 0
  );
}

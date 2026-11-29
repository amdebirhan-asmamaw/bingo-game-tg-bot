import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeHistoryItem } from "../features/history/history.api";
import { mapWinnerResult } from "../features/games/games.mappers";
import { buildCartelaPatternOverlay } from "../features/games/patterns/cartela-pattern-overlay";
import { resolveWinnerPatternCells } from "../features/games/winner-pattern-cells";

const STRING_BOARD = {
  number: 7257,
  b: ["3", "11", "7", "14", "1"],
  i: ["18", "22", "29", "16", "24"],
  n: ["31", "38", "FREE", "41", "44"],
  g: ["47", "51", "55", "59", "46"],
  o: ["62", "68", "73", "65", "70"],
};

describe("History Cartela Replay & Made Pattern Overlay", () => {
  it("normalizeHistoryItem parses string-encoded cartela columns from backend into numeric matrix", () => {
    const entry = normalizeHistoryItem({
      id: "sess-1",
      playCode: "4501",
      entryFee: "20",
      prizeAmount: "1000",
      status: "FINISHED",
      gameSlot: {
        name: "Chain Bingo",
        category: "CHAIN_GAME",
        gameRule: { key: "TWO_LINES", name: "2 lines" },
      },
      myCartelas: [
        {
          id: "gc-1",
          cartelaId: "c-7257",
          cartelaNumber: 7257,
          isWinner: false,
          status: "REGISTERED",
          cartela: STRING_BOARD,
        },
        {
          id: "gc-2",
          cartelaId: "c-100",
          cartelaNumber: 100,
          isWinner: false,
          status: "BLOCKED",
          blockReason: "Pattern incomplete",
          activeNumberWhenBlocked: { letter: "B", number: 11 },
          cartela: STRING_BOARD,
        },
      ],
    });

    assert.equal(entry.gameRuleKey, "TWO_LINES");
    assert.equal(entry.gameRuleName, "2 lines");
    assert.equal(entry.myCartelas.length, 2);

    const card = entry.myCartelas[0]!;
    assert.deepEqual(card.matrix?.[0], [3, 11, 7, 14, 1]);
    assert.deepEqual(card.matrix?.[2], [31, 38, 0, 41, 44]);
    assert.deepEqual(card.b, [3, 11, 7, 14, 1]);
    assert.deepEqual(card.n, [31, 38, null, 41, 44]);

    const blocked = entry.myCartelas[1]!;
    assert.equal(blocked.blockReason, "Pattern incomplete");
    assert.deepEqual(blocked.activeNumberWhenBlocked, { letter: "B", number: 11 });
  });

  it("mapWinnerResult preserves completedPatterns geometry for overlay rendering", () => {
    const mapped = mapWinnerResult({
      gameCartelaId: "gc-win",
      cartelaId: "c-7257",
      cartelaNumber: 7257,
      owner: "ME",
      amount: "500.00",
      ...STRING_BOARD,
      winningBallCellIndex: 14,
      lastCalledNumber: { letter: "O", number: 73 },
      completedPatterns: [
        {
          type: "ROW",
          key: "ROW_3",
          numbers: [7, 29, 55, 73],
          cells: [
            [2, 0],
            [2, 1],
            [2, 2],
            [2, 3],
            [2, 4],
          ],
        },
        {
          type: "COLUMN",
          key: "COLUMN_1",
          numbers: [3, 11, 7, 14, 1],
          cells: [
            [0, 0],
            [1, 0],
            [2, 0],
            [3, 0],
            [4, 0],
          ],
        },
      ],
    });

    assert.equal(mapped.completedPatterns?.length, 2);
    assert.deepEqual(mapped.completedPatterns?.[0]?.cellIndices, [10, 11, 12, 13, 14]);
    assert.deepEqual(mapped.completedPatterns?.[1]?.cellIndices, [0, 5, 10, 15, 20]);

    const overlay = buildCartelaPatternOverlay(mapped.completedPatterns, mapped.winningCellIndices);
    assert.deepEqual(overlay.lines, [
      [10, 11, 12, 13, 14],
      [0, 5, 10, 15, 20],
    ]);
  });

  it("buildCartelaPatternOverlay classifies squares, big shapes, corners, and fallback lines", () => {
    const sqOverlay = buildCartelaPatternOverlay([
      { type: "SQUARE_2X2", key: "SQUARE_2X2_R1C4", cellIndices: [3, 4, 8, 9] },
    ]);
    assert.deepEqual(sqOverlay.squares, [{ minRow: 0, maxRow: 1, minCol: 3, maxCol: 4 }]);

    const bigLOverlay = buildCartelaPatternOverlay([
      { type: "BIG_L", key: "BIG_L_1", cellIndices: [0, 5, 10, 15, 20, 21, 22, 23, 24] },
    ]);
    assert.deepEqual(bigLOverlay.shapePolylines, [[0, 20, 24]]);

    const cornersOverlay = buildCartelaPatternOverlay([
      { type: "FOUR_CORNERS", key: "FOUR_CORNERS", cellIndices: [0, 4, 20, 24] },
    ]);
    assert.deepEqual(cornersOverlay.cornerHighlightCells, [0, 4, 20, 24]);

    const fallbackOverlay = buildCartelaPatternOverlay(undefined, [5, 6, 7, 8, 9, 1, 6, 11, 16, 21]);
    assert.deepEqual(fallbackOverlay.lines, [
      [5, 6, 7, 8, 9],
      [1, 6, 11, 16, 21],
    ]);
  });

  it("resolveWinnerPatternCells falls back to rule evaluation when server sends no pattern cells", () => {
    const mapped = mapWinnerResult({
      gameCartelaId: "gc-fallback",
      cartelaId: "c-7257",
      cartelaNumber: 7257,
      owner: "ME",
      amount: "250.00",
      ...STRING_BOARD,
      winningBallCellIndex: 14,
      lastCalledNumber: { letter: "O", number: 73 },
      completedPatterns: [],
    });

    const cells = resolveWinnerPatternCells(mapped, {
      ruleKey: "ONE_LINE",
      calledBalls: [
        { number: 7, order: 1 },
        { number: 29, order: 2 },
        { number: 55, order: 3 },
        { number: 73, order: 4 },
      ],
    });
    assert.deepEqual(cells, [10, 11, 12, 13, 14]);
  });
});

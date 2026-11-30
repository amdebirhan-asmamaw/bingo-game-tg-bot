import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCartelaRule } from "../features/games/cartela-pattern-evaluator";
import { formatEtb } from "../lib/utils/money.util";

// Rules spanning every spec shape: lines, groups, full house, overlap-free and mixed combos.
const RULES = [
  "ONE_LINE",
  "TWO_LINES",
  "FULL_HOUSE",
  "FOUR_CORNERS",
  "ONE_SQUARE",
  "TWO_LINES_TWO_SQUARES",
  "THREE_SMALL_T",
  "BIG_T_TWO_LINES",
  "TWO_ANGLES_THREE_LINES",
];

let seed = 7;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

function randomMarks(): Set<number> {
  const density = 0.35 + rand() * 0.6;
  const marked = new Set<number>();
  for (let i = 0; i < 25; i += 1) if (rand() < density) marked.add(i);
  return marked;
}

test("pruned one-away search finds exactly the brute-force one-away cells", () => {
  for (const rule of RULES) {
    for (let trial = 0; trial < 150; trial += 1) {
      const marked = randomMarks();
      const result = evaluateCartelaRule("c", new Set(marked), rule);
      if (result.hasLocalPatternComplete) continue;
      // Brute force: every unmarked cell, completeness only.
      const expected: number[] = [];
      for (let cell = 0; cell < 25; cell += 1) {
        if (cell === 12 || marked.has(cell)) continue;
        const withCell = new Set(marked).add(cell);
        if (evaluateCartelaRule("c", withCell, rule, { lookahead: false }).hasLocalPatternComplete) {
          expected.push(cell);
        }
      }
      assert.deepEqual(result.oneAwayCellIndices, expected, `${rule} ${[...marked].join(",")}`);
    }
  }
});

test("lookahead-free evaluation agrees on completion and pattern cells", () => {
  for (const rule of RULES) {
    for (let trial = 0; trial < 150; trial += 1) {
      const marked = randomMarks();
      const full = evaluateCartelaRule("c", new Set(marked), rule);
      const fast = evaluateCartelaRule("c", new Set(marked), rule, { lookahead: false });
      assert.equal(fast.hasLocalPatternComplete, full.hasLocalPatternComplete);
      assert.equal(fast.isClaimReady, full.isClaimReady);
      assert.deepEqual(fast.completedPatternCells, full.completedPatternCells);
      assert.deepEqual(fast.oneAwayCellIndices, []);
    }
  }
});

test("formatEtb: app-wide amount display", () => {
  const sep = (1000).toLocaleString().charAt(1); // locale grouping separator
  assert.equal(formatEtb(1000), `1${sep}000 ETB`);
  assert.equal(formatEtb("12.5"), "12.5 ETB");
  assert.equal(formatEtb(12.345), "12.35 ETB");
  assert.equal(formatEtb(null), "0 ETB");
  assert.equal(formatEtb("oops"), "0 ETB");
});

import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthoritativeCartela } from "../features/games/hooks/use-arena-marks";
import { flattenCartelaMatrix } from "../features/cartelas/cartela-evaluator";

const SAMPLE_MATRIX: number[][] = [
  [1, 2, 3, 4, 5],       // B col
  [16, 17, 18, 19, 20],  // I col
  [31, 32, 0, 34, 35],   // N col (center FREE = 0)
  [46, 47, 48, 49, 50],  // G col
  [61, 62, 63, 64, 65],  // O col
];

test("evaluateAuthoritativeCartela ignores uncalled manual taps and requires calledNumbers", () => {
  const cells = flattenCartelaMatrix(SAMPLE_MATRIX);
  // Top row values are [1, 16, 31, 46, 61]. Only 4 of them called:
  const fourCalled = new Set<number>([1, 16, 31, 46]);
  const resBefore = evaluateAuthoritativeCartela("gc-1", cells, fourCalled, "ONE_LINE");
  assert.equal(resBefore.hasLocalPatternComplete, false);
  assert.equal(resBefore.isOneAway, true);

  // Once 61 is called by the server, authoritative eval marks it claim-ready
  const fiveCalled = new Set<number>([1, 16, 31, 46, 61]);
  const resAfter = evaluateAuthoritativeCartela("gc-1", cells, fiveCalled, "ONE_LINE");
  assert.equal(resAfter.hasLocalPatternComplete, true);
  assert.deepEqual(
    [...resAfter.completedPatternCells].sort((a, b) => a - b),
    [0, 1, 2, 3, 4],
  );
});

test("evaluateAuthoritativeCartela uses FREE center cell automatically for N-column line", () => {
  const cells = flattenCartelaMatrix(SAMPLE_MATRIX);
  // Middle row [3, 18, FREE, 48, 63]
  const called = new Set<number>([3, 18, 48, 63]);
  const res = evaluateAuthoritativeCartela("gc-2", cells, called, "ONE_LINE");
  assert.equal(res.hasLocalPatternComplete, true);
});

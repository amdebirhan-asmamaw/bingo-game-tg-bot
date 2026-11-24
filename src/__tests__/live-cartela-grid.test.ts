import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LIVE_CARTELA_GRID_CLASS } from "../features/games/components/arena/arena-cartela-list";
import { resolveCellVisual } from "../features/cartelas/components/cartela-card";
import { FREE_CELL_INDEX } from "../features/cartelas/cartela-evaluator";

describe("2-Column Live Cartela Grid & Cell Visuals (mobile parity)", () => {
  it("uses unconditional 2-column grid classes without single-column fallback", () => {
    assert.match(LIVE_CARTELA_GRID_CLASS, /\bgrid-cols-2\b/);
    assert.doesNotMatch(LIVE_CARTELA_GRID_CLASS, /\bgrid-cols-1\b/);
    assert.doesNotMatch(LIVE_CARTELA_GRID_CLASS, /min-\[560px\]/);
  });

  it("highlights FREE center, 1-away cells, completed pattern cells, and latest marked ball", () => {
    const base = {
      marked: new Set<number>([0, 6, 12]),
      called: new Set<number>([3, 22, 48]),
      pattern: new Set<number>(),
      oneAway: new Set<number>([18]),
      last: 22,
    };

    assert.equal(resolveCellVisual(FREE_CELL_INDEX, 0, base), "free");
    assert.equal(resolveCellVisual(18, 55, base), "oneAway");
    assert.equal(resolveCellVisual(6, 22, base), "last");
    assert.equal(resolveCellVisual(0, 3, base), "marked");
    assert.equal(resolveCellVisual(3, 48, base), "called");
    assert.equal(resolveCellVisual(4, 61, base), "plain");
  });
});

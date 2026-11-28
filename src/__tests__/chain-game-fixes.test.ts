import test from "node:test";
import assert from "node:assert/strict";
import {
  isChainRoundArmed,
  patternUsesRoundBall,
  resolveChainRoundBaseline,
} from "../features/games/chain-round-armed";
import { chainPrizeSummary } from "../features/games/chain-prizes";
import { chainInterRoundResults } from "../features/games/chain-round-results";
import { mapWinnerResult } from "../features/games/games.mappers";
import type { SessionWinnerResult } from "../features/games/games.types";
import { initialLiveState, liveGameReducer } from "../features/games/live-state-engine";
import { resolveWinnerPatternCells } from "../features/games/winner-pattern-cells";

// Columns B..O, rows top→bottom; 0 is the FREE cell. Row 0 = 1 16 31 46 61.
const MATRIX = [
  [1, 2, 3, 4, 5],
  [16, 17, 18, 19, 20],
  [31, 32, 0, 34, 35],
  [46, 47, 48, 49, 50],
  [61, 62, 63, 64, 65],
];

function winner(overrides: Partial<SessionWinnerResult> = {}): SessionWinnerResult {
  return {
    gameCartelaId: "g1",
    cartelaId: "c1",
    cartelaNumber: 7,
    isMine: false,
    amount: 500,
    matrix: MATRIX,
    winningCellIndices: [],
    winningBallCellIndex: null,
    lastCalledNumber: null,
    ...overrides,
  };
}

test("chain round gate fails closed when the round start is unknown", () => {
  const balls = [
    { number: 1, order: 1 },
    { number: 16, order: 2 },
  ];
  // Round 2, no previous winning ball, no boundary record (reload): BINGO stays off.
  assert.equal(
    isChainRoundArmed({ isChainGame: true, roundIndex: 2, roundResults: [], calledBalls: balls, roundStartOrder: null }),
    false,
  );
  // Previous winning ball known but the ball list hasn't loaded it yet.
  assert.equal(
    isChainRoundArmed({
      isChainGame: true,
      roundIndex: 2,
      roundResults: [{ roundIndex: 1, winningBallNumber: 61 }],
      calledBalls: balls,
      roundStartOrder: null,
    }),
    false,
  );
  assert.equal(
    resolveChainRoundBaseline({ roundIndex: 2, roundResults: [], calledBalls: balls, roundStartOrder: 2 }),
    2,
  );
});

test("a pattern counts for the round only if it uses a ball drawn in that round", () => {
  const cells = [1, 16, 31, 46, 61];
  assert.equal(patternUsesRoundBall([0, 1, 2, 3, 4], cells, new Set([61])), true);
  assert.equal(patternUsesRoundBall([0, 1, 2, 3, 4], cells, new Set([70])), false);
  assert.equal(patternUsesRoundBall([], cells, new Set([1])), false);
});

test("round boundary keeps the first record per round; seeding never overrides it", () => {
  let state = liveGameReducer(initialLiveState, {
    type: "RECONCILE_SNAPSHOT",
    sessionId: "s1",
    balls: [
      { number: 1, letter: "B", order: 1 },
      { number: 61, letter: "O", order: 2 },
    ],
  });
  state = liveGameReducer(state, { type: "CHAIN_ROUND_BOUNDARY", round: 2 });
  assert.deepEqual([state.roundStartOrder, state.roundStartRound], [2, 2]);
  state = liveGameReducer(state, { type: "ADD_CALLED_BALL", sessionId: "s1", ball: { number: 16, letter: "I", order: 3 } });
  // round_started for the same round arrives later: the boundary stays at order 2.
  state = liveGameReducer(state, { type: "CHAIN_ROUND_BOUNDARY", round: 2 });
  assert.equal(state.roundStartOrder, 2);
  state = liveGameReducer(state, { type: "SEED_ROUND_START", round: 2, order: 3 });
  assert.equal(state.roundStartOrder, 2);
  state = liveGameReducer(state, { type: "SEED_ROUND_START", round: 3, order: 3 });
  assert.deepEqual([state.roundStartOrder, state.roundStartRound], [3, 3]);
});

test("inter-round results never hide every winner on a mismatched list", () => {
  const rows = [winner({ gameCartelaId: "g1", cartelaNumber: 8209 }), winner({ gameCartelaId: "g2", cartelaNumber: 9657 })];
  // Winner list from an earlier round (stale socket event): show the server's rows.
  assert.equal(chainInterRoundResults(rows, { winners: [{ cartelaNumber: 51 }] }).length, 2);
});

test("chain prize summary: total pool, active round prize, per-round ladder", () => {
  const summary = chainPrizeSummary({
    prizeAmount: 3000,
    prizePool: 3000,
    roundPrizes: ["1000", "1000", "1000"],
    roundPrizeAmount: 1000,
    roundCount: 3,
    roundIndex: 2,
  });
  assert.deepEqual(summary, { total: 3000, currentRound: 1000, perRound: [1000, 1000, 1000] });
  // Plan amounts win over the session ladder; missing total falls back to the sum.
  const fromPlan = chainPrizeSummary(
    { prizePool: 0, roundCount: 2, roundIndex: 1 },
    [
      { roundIndex: 1, prizeAmount: 400 },
      { roundIndex: 2, prizeAmount: 600 },
    ],
  );
  assert.equal(fromPlan.total, 1000);
  assert.equal(fromPlan.currentRound, 400);
});

test("winner mapper reads flat cellIndices and pattern numbers", () => {
  const mapped = mapWinnerResult({
    gameCartelaId: "g1",
    cartelaId: "c1",
    cartelaNumber: 7,
    amount: "500",
    b: [1, 2, 3, 4, 5],
    i: [16, 17, 18, 19, 20],
    n: [31, 32, "FREE", 34, 35],
    g: [46, 47, 48, 49, 50],
    o: [61, 62, 63, 64, 65],
    completedPatterns: [{ key: "ROW_1", cellIndices: [4, 0, 1], numbers: [1, 16, 61] }],
  } as never);
  assert.deepEqual(mapped.winningCellIndices, [0, 1, 4]);
  assert.deepEqual(mapped.patternNumbers, [1, 16, 61]);
});

test("winner pattern cells: server cells, then numbers, then the round rule", () => {
  assert.deepEqual(resolveWinnerPatternCells(winner({ winningCellIndices: [3] })), [3]);
  assert.deepEqual(
    resolveWinnerPatternCells(winner({ patternNumbers: [1, 16, 31, 46, 61] })).sort((a, b) => a - b),
    [0, 1, 2, 3, 4],
  );
  // No pattern from the server: rebuild it from balls called up to the winning ball.
  const balls = [1, 16, 31, 46, 61, 2].map((number, i) => ({ number, order: i + 1 }));
  const cells = resolveWinnerPatternCells(winner({ lastCalledNumber: { letter: "O", number: 61 } }), {
    ruleKey: "ONE_LINE",
    calledBalls: balls,
  });
  for (const idx of [0, 1, 3, 4]) assert.ok(cells.includes(idx), `cell ${idx} highlighted`);
  // Nothing to go on: no fabricated pattern.
  assert.deepEqual(resolveWinnerPatternCells(winner()), []);
});

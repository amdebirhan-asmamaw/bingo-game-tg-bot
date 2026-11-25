import test from "node:test";
import assert from "node:assert/strict";
import { sortArenaEntries, type SortableArenaEntry } from "../features/games/arena-sort";
import { isChainRoundArmed } from "../features/games/chain-round-armed";
import { getClaimBlocker } from "../features/claims/claim-eligibility";
import { initialLiveState, liveGameReducer } from "../features/games/live-state-engine";
import {
  CANCELLED_ADVANCE_SECONDS,
  resolveAdvanceDeadline,
  resolveNextSession,
} from "../features/games/next-game-advance";
import type { GameSession, OperationsSnapshot } from "../features/games/games.types";
import { parseChainRound } from "../lib/socket/socket-payloads";

type Entry = SortableArenaEntry & { id: string };

function entry(
  id: string,
  cartelaNumber: number,
  progress: Partial<Entry["progress"]>,
  status = "REGISTERED",
): Entry {
  return {
    id,
    cartela: { cartelaNumber, status },
    progress: {
      hasLocalPatternComplete: false,
      isOneAway: false,
      missingCellCount: 10,
      completedClassicLineCount: 0,
      markedCount: 1,
      ...progress,
    },
  };
}

test("SMART sort: complete, one away, then fewest remaining; far cards keep order", () => {
  const list = [
    entry("far-a", 1, { missingCellCount: 9 }),
    entry("three", 2, { missingCellCount: 3 }),
    entry("far-b", 3, { missingCellCount: 6 }),
    entry("one", 4, { isOneAway: true, missingCellCount: 1 }),
    entry("done", 5, { hasLocalPatternComplete: true, missingCellCount: 0 }),
    entry("two", 6, { missingCellCount: 2 }),
  ];
  assert.deepEqual(
    sortArenaEntries(list, "smart").map((e) => e.id),
    ["done", "one", "two", "three", "far-a", "far-b"],
  );
});

test("SMART sort: ties break on marked count then cartela number", () => {
  const list = [
    entry("b", 20, { missingCellCount: 2, markedCount: 5 }),
    entry("a", 10, { missingCellCount: 2, markedCount: 5 }),
    entry("c", 30, { missingCellCount: 2, markedCount: 8 }),
  ];
  assert.deepEqual(sortArenaEntries(list, "smart").map((e) => e.id), ["c", "a", "b"]);
});

test("SMART sort: settled cards sink while live, winners lead in review", () => {
  const list = [
    entry("blocked", 1, { hasLocalPatternComplete: true }, "BLOCKED"),
    entry("winner", 2, { hasLocalPatternComplete: true }, "WINNER"),
    entry("live", 3, { missingCellCount: 3 }),
  ];
  assert.deepEqual(sortArenaEntries(list, "smart").map((e) => e.id), ["live", "winner", "blocked"]);
  assert.deepEqual(sortArenaEntries(list, "smart", true).map((e) => e.id), ["winner", "live", "blocked"]);
});

test("chain round arming: round 1 and non-chain games are always armed", () => {
  const balls = [{ number: 5, order: 1 }];
  assert.equal(isChainRoundArmed({ isChainGame: false, roundIndex: 3, roundResults: [], calledBalls: balls, roundStartOrder: 1 }), true);
  assert.equal(isChainRoundArmed({ isChainGame: true, roundIndex: 1, roundResults: [], calledBalls: balls, roundStartOrder: null }), true);
});

test("chain round arming: round 2 waits for a ball after round 1's winning ball", () => {
  const roundResults = [{ roundIndex: 1, winningBallNumber: 67 }];
  const before = [
    { number: 15, order: 1 },
    { number: 67, order: 2 },
  ];
  const after = [...before, { number: 40, order: 3 }];
  assert.equal(
    isChainRoundArmed({ isChainGame: true, roundIndex: 2, roundResults, calledBalls: before, roundStartOrder: null }),
    false,
  );
  assert.equal(
    isChainRoundArmed({ isChainGame: true, roundIndex: 2, roundResults, calledBalls: after, roundStartOrder: null }),
    true,
  );
});

test("chain round arming: falls back to the order seen at the round boundary", () => {
  const balls = [
    { number: 15, order: 1 },
    { number: 26, order: 2 },
  ];
  assert.equal(isChainRoundArmed({ isChainGame: true, roundIndex: 3, roundResults: [], calledBalls: balls, roundStartOrder: 2 }), false);
  assert.equal(
    isChainRoundArmed({
      isChainGame: true,
      roundIndex: 3,
      roundResults: [],
      calledBalls: [...balls, { number: 51, order: 3 }],
      roundStartOrder: 2,
    }),
    true,
  );
});

test("claim blocker reports awaitingRoundBall after the chain pause", () => {
  const base = {
    gameStatus: "PLAYING" as const,
    cardStatus: "REGISTERED" as const,
    claimPhase: "idle" as const,
    calledCount: 31,
    nowMs: 0,
    isChainPause: false,
  };
  assert.equal(getClaimBlocker({ ...base, roundArmed: false }), "awaitingRoundBall");
  assert.equal(getClaimBlocker({ ...base, roundArmed: false, isChainPause: true }), "chainPause");
  assert.equal(getClaimBlocker({ ...base, roundArmed: true }), null);
  assert.equal(getClaimBlocker(base), null);
});

test("CHAIN_ROUND_BOUNDARY records the highest called order", () => {
  let state = liveGameReducer(initialLiveState, {
    type: "RECONCILE_SNAPSHOT",
    sessionId: "s1",
    balls: [
      { number: 1, letter: "B", order: 1 },
      { number: 20, letter: "I", order: 2 },
    ],
  });
  state = liveGameReducer(state, { type: "CHAIN_ROUND_BOUNDARY" });
  assert.equal(state.roundStartOrder, 2);
});

test("chain:round_finished exposes the next round's prize", () => {
  const ev = parseChainRound({
    sessionId: "s1",
    finishedRoundIndex: 1,
    nextRoundIndex: 2,
    roundPrizeAmount: "1000",
    nextRoundPrizeAmount: "1500",
    winners: [],
  });
  assert.equal(ev?.roundIndex, 2);
  assert.equal(ev?.roundPrizeAmount, 1500);
});

function session(id: string, status: GameSession["status"], extra: Partial<GameSession> = {}): GameSession {
  return { id, slotId: null, status, entryFee: 10, prizePool: 100, ...extra } as GameSession;
}

test("next game: registration game wins, never the finished session itself", () => {
  const finished = session("old", "FINISHED");
  const next = session("new", "READY");
  const ops = { liveGame: finished, checkingGame: null, registrationOpenGame: next, queue: [] } as unknown as OperationsSnapshot;
  assert.equal(resolveNextSession(finished, ops)?.id, "new");
  const opsNoNext = { liveGame: finished, checkingGame: null, registrationOpenGame: null, queue: [] } as unknown as OperationsSnapshot;
  assert.equal(resolveNextSession(finished, opsNoNext), null);
});

test("advance deadline: finished uses the display hold, cancelled moves on fast", () => {
  const finishedAt = "2026-01-01T00:00:00.000Z";
  assert.equal(
    resolveAdvanceDeadline(session("a", "FINISHED", { finishedAt }), 60, 0),
    "2026-01-01T00:01:00.000Z",
  );
  assert.equal(
    resolveAdvanceDeadline(session("b", "CANCELLED", { finishedAt }), 60, 0),
    new Date(Date.parse(finishedAt) + CANCELLED_ADVANCE_SECONDS * 1000).toISOString(),
  );
  assert.equal(resolveAdvanceDeadline(session("c", "PLAYING"), 60, 0), null);
});

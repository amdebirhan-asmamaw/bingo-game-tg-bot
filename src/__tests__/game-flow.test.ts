import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
  mapCalledNumbers,
  mapClaimResponse,
  mapOperations,
  mapRegistrationState,
  mapSession,
  mapWinnerResults,
  mergeSessionViews,
} from "../features/games/games.mappers";
import { mapCatalog, mapGameCartelas } from "../features/cartelas/cartelas.mappers";
import { initialLiveState, liveGameReducer, mergeCalledBalls, type CalledBall } from "../features/games/live-state-engine";
import { getClaimBlocker } from "../features/claims/claim-eligibility";
import { ClaimStore, RECHECK_BACKOFF_MS, type ClaimTransport } from "../features/claims/claim-store";
import { registrationCost, remainingCartelaSlots, sampleWithoutReplacement } from "../features/cartelas/registration-rules";
import { buildPickerItems } from "../features/games/hooks/use-registration-selection";
import { resolveLivePresentationPhase } from "../features/games/live-presentation-phase";
import { ApiError } from "../lib/http/api-client";
import type { ClaimOutcome } from "../features/games/games.mappers";

// ---------- fixtures shaped exactly like the backend serializers ----------

const operationItem = {
  slotId: "slot-1",
  sessionId: "sess-1",
  staticCode: "G1",
  playCode: "P-100",
  rawStatus: "PLAYING",
  playerStatus: "playing",
  gameRule: { id: "r1", key: "ONE_LINE", name: "One line" },
  category: "NORMAL",
  isBonus: false,
  isBigGame: false,
  maxCartelasPerPlayer: 10,
  entryFee: "10.00",
  prizePerCartela: "8.00",
  prizeAmount: "160.00",
  registeredCartelasCount: 20,
  calledNumbersCount: 7,
  sortOrder: 1,
  operationMode: "AUTO",
  registrationDurationSeconds: 180,
  autoCallIntervalSeconds: 18,
  registrationOpensAt: null,
  scheduledStartAt: null,
  canRegister: false,
  nextAutoCallAt: "2026-11-23T10:00:18.000Z",
};

const board = { b: [1, 2, 3, 4, 5], i: [16, 17, 18, 19, 20], n: [31, 32, "FREE", 34, 35], g: [46, 47, 48, 49, 50], o: [61, 62, 63, 64, 65] };

// ---------- mappers ----------

test("mapOperations reads sessionId/rawStatus/queue/serverNow from the real DTO", () => {
  const ops = mapOperations({
    liveGame: operationItem,
    checkingGame: null,
    registrationOpenGame: null,
    queue: [{ ...operationItem, sessionId: null, slotId: "slot-2", rawStatus: "NEXT", category: "BONUS" }],
    serverNow: "2026-11-23T10:00:00.000Z",
  });
  assert.equal(ops.liveGame?.id, "sess-1");
  assert.equal(ops.liveGame?.slotId, "slot-1");
  assert.equal(ops.liveGame?.status, "PLAYING");
  assert.equal(ops.liveGame?.prizePool, 160);
  assert.equal(ops.liveGame?.entryFee, 10);
  assert.equal(ops.liveGame?.maxCartelasPerPlayer, 10);
  assert.equal(ops.queue.length, 1);
  assert.equal(ops.queue[0].sessionId, null);
  assert.equal(ops.serverNow, "2026-11-23T10:00:00.000Z");
});

test("mapSession handles a game:finished slot+session snapshot (id is the slot)", () => {
  const s = mapSession({ id: "slot-1", sessionId: "sess-9", status: "FINISHED", prizeAmount: "50", winnerResults: [] });
  assert.equal(s?.id, "sess-9");
  assert.equal(s?.slotId, "slot-1");
  assert.equal(s?.status, "FINISHED");
});

test("mapSession rejects payloads without a session id or known status", () => {
  assert.equal(mapSession({ status: "PLAYING" }), null);
  assert.equal(mapSession({ id: "x", status: "WHATEVER" }), null);
});

test("mapCalledNumbers reads { totalCount, calledNumbers } and sorts by order", () => {
  const balls = mapCalledNumbers({
    totalCount: 2,
    calledNumbers: [
      { letter: "I", number: 20, order: 2 },
      { letter: "B", number: 5, order: 1 },
    ],
  });
  assert.deepEqual(balls.map((b) => b.number), [5, 20]);
});

test("mapGameCartelas maps nested boards; FREE centre becomes 0 and cancelled cards drop", () => {
  const cards = mapGameCartelas([
    { id: "gc1", gameSessionId: "sess-1", cartelaId: "c1", status: "REGISTERED", cartela: { id: "c1", number: 7, ...board } },
    { id: "gc2", gameSessionId: "sess-1", cartelaId: "c2", status: "CANCELLED", cartela: { id: "c2", number: 8, ...board } },
  ]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].cartelaNumber, 7);
  assert.equal(cards[0].cartelaId, "c1");
  assert.equal(cards[0].matrix[2][2], 0);
  assert.equal(cards[0].matrix[4][0], 61);
});

test("mapCatalog accepts the plain array and the paged { items } shape", () => {
  assert.deepEqual(mapCatalog([{ id: "b", number: 2 }, { id: "a", number: 1 }]).map((c) => c.cartelaNumber), [1, 2]);
  assert.equal(mapCatalog({ items: [{ id: "a", number: 1 }], nextCursor: null }).length, 1);
});

test("mapRegistrationState reads registeredCartelasSummary", () => {
  const state = mapRegistrationState({
    sessionId: "sess-1",
    registeredCartelasSummary: [{ cartelaId: "c1", cartelaNumber: 1, owner: "OTHER", status: "REGISTERED" }],
    myCartelaIds: ["c2"],
    entryFee: "10",
    maxCartelasPerPlayer: 5,
    remainingFreeCartelas: null,
    registeredCartelasCount: 2,
    reservedCartelasCount: 0,
  });
  assert.equal(state?.cartelas[0].owner, "OTHER");
  assert.equal(state?.maxCartelasPerPlayer, 5);
});

test("mapWinnerResults converts [row,col] pattern cells to flat indices", () => {
  const [w] = mapWinnerResults({
    winnerResults: [
      {
        gameCartelaId: "gc1",
        cartelaId: "c1",
        cartelaNumber: 7,
        owner: "ME",
        amount: "80.00",
        ...board,
        completedPatterns: [{ cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]] }],
        winningBallCellIndex: 4,
      },
    ],
  });
  assert.equal(w.isMine, true);
  assert.equal(w.amount, 80);
  assert.deepEqual(w.winningCellIndices, [0, 1, 2, 3, 4]);
});

test("mapClaimResponse: nested POST shape and flat status shape; CHECKING is not a win", () => {
  assert.equal(mapClaimResponse({ claim: { status: "CHECKING" }, isWinner: false }).isWinner, false);
  assert.equal(mapClaimResponse({ claim: { status: "VALID" }, isWinner: true }).status, "VALID");
  const flat = mapClaimResponse({ status: "INVALID", reasonCode: "INVALID_LATE_CLAIM" });
  assert.equal(flat.status, "INVALID");
  assert.equal(flat.reasonCode, "INVALID_LATE_CLAIM");
});

test("mergeSessionViews never moves a session backwards in its lifecycle", () => {
  const ops = mapSession(operationItem)!;
  const staleDetail = { ...ops, status: "READY" as const, roundPausedUntil: "2026-01-01T00:00:00Z" };
  const merged = mergeSessionViews(ops, staleDetail)!;
  assert.equal(merged.status, "PLAYING");
  const fresherDetail = { ...ops, status: "WINNER_WINDOW" as const };
  assert.equal(mergeSessionViews(ops, fresherDetail)!.status, "WINNER_WINDOW");
});

// ---------- live state engine ----------

const ball = (order: number, number: number): CalledBall => ({ order, number, letter: "B" });

test("an empty snapshot never erases called balls", () => {
  const local = [ball(1, 5), ball(2, 9)];
  assert.equal(mergeCalledBalls(local, []), local);
});

test("snapshot is authoritative for its orders, keeps newer socket balls", () => {
  const merged = mergeCalledBalls([ball(1, 5), ball(2, 9), ball(4, 30)], [ball(1, 5), ball(2, 11), ball(3, 12)]);
  assert.deepEqual(merged.map((b) => [b.order, b.number]), [[1, 5], [2, 11], [3, 12], [4, 30]]);
});

test("reducer flags gaps, ignores duplicates, and RESET_ROUND clears balls", () => {
  let s = liveGameReducer(initialLiveState, { type: "ADD_CALLED_BALL", sessionId: "s", ball: ball(1, 5) });
  s = liveGameReducer(s, { type: "ADD_CALLED_BALL", sessionId: "s", ball: ball(3, 7) });
  assert.equal(s.syncGapDetected, true);
  const dup = liveGameReducer(s, { type: "ADD_CALLED_BALL", sessionId: "s", ball: ball(4, 5) });
  assert.equal(dup, s);
  s = liveGameReducer(s, { type: "RECONCILE_SNAPSHOT", sessionId: "s", balls: [ball(1, 5), ball(2, 6), ball(3, 7)] });
  assert.equal(s.syncGapDetected, false);
  assert.equal(s.highestOrder, 3);
  const other = liveGameReducer(s, { type: "ADD_CALLED_BALL", sessionId: "other", ball: ball(4, 40) });
  assert.equal(other, s, "events for another session are ignored");
  s = liveGameReducer(s, { type: "RESET_ROUND" });
  assert.equal(s.calledBalls.length, 0);
  assert.equal(s.sessionId, "s");
});

test("phase resolution uses the injected server time", () => {
  const game = { ...mapSession({ ...operationItem, rawStatus: "READY", scheduledStartAt: "2026-11-23T10:00:00.000Z", canRegister: undefined })!, calledNumbersCount: 0 };
  const before = Date.parse("2026-11-23T09:59:00.000Z");
  const after = Date.parse("2026-11-23T10:00:01.000Z");
  assert.equal(resolveLivePresentationPhase({ game, calledNumbersCount: 0, nowMs: before }), "registrationOpen");
  assert.equal(resolveLivePresentationPhase({ game, calledNumbersCount: 0, nowMs: after }), "preparingGame");
});

// ---------- claim eligibility ----------

const baseEligibility = {
  gameStatus: "PLAYING" as const,
  cardStatus: "REGISTERED" as const,
  claimPhase: "idle" as const,
  calledCount: 3,
  nowMs: 0,
  isChainPause: false,
};

test("claim eligibility mirrors mobile rules", () => {
  assert.equal(getClaimBlocker(baseEligibility), null);
  assert.equal(getClaimBlocker({ ...baseEligibility, gameStatus: "READY" }), "notLive");
  assert.equal(getClaimBlocker({ ...baseEligibility, calledCount: 0 }), "noBallsYet");
  assert.equal(getClaimBlocker({ ...baseEligibility, cardStatus: "BLOCKED" }), "cardBlocked");
  assert.equal(getClaimBlocker({ ...baseEligibility, claimPhase: "checking" }), "claimInFlight");
  assert.equal(getClaimBlocker({ ...baseEligibility, isChainPause: true }), "chainPause");
  assert.equal(
    getClaimBlocker({ ...baseEligibility, gameStatus: "WINNER_WINDOW", winnerWindowEndsAt: new Date(1000).toISOString(), nowMs: 2000 }),
    "windowClosed",
  );
});

// ---------- claim store state machine ----------

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
    map,
  };
}

const outcome = (status: ClaimOutcome["status"], extra: Partial<ClaimOutcome> = {}): ClaimOutcome => ({
  claimAttemptId: null,
  status,
  isWinner: status === "VALID",
  reasonCode: null,
  retryAllowed: false,
  gameStatus: null,
  winnerWindowEndsAt: null,
  message: null,
  ...extra,
});

const flush = () => new Promise((r) => setImmediate(r));

test("claim: CHECKING response stays 'checking' (no false win), then resolves VALID via status", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const storage = memoryStorage();
    const transport: ClaimTransport = {
      submit: async () => outcome("CHECKING"),
      status: async () => outcome("VALID"),
    };
    const store = new ClaimStore("sess", transport, storage);
    const resolved: string[] = [];
    store.onResolved((r) => resolved.push(r.phase));

    assert.equal(store.claim("gc1"), true);
    assert.equal(store.claim("gc1"), false, "one claim in flight per card");
    assert.equal(storage.map.size, 1, "attempt id persisted before the response");
    await flush();
    assert.equal(store.get("gc1").phase, "checking");
    assert.deepEqual(resolved, []);

    mock.timers.tick(RECHECK_BACKOFF_MS[0]);
    await flush();
    assert.equal(store.get("gc1").phase, "valid");
    assert.deepEqual(resolved, ["valid"]);
    assert.equal(storage.map.size, 0, "persisted attempt cleared once settled");
    store.dispose();
  } finally {
    mock.timers.reset();
  }
});

test("claim: timeout → status 404 → re-send with the SAME attempt id", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const sentIds: string[] = [];
    let calls = 0;
    const transport: ClaimTransport = {
      submit: async (p) => {
        sentIds.push(p.claimAttemptId);
        calls += 1;
        if (calls === 1) throw new DOMException("timeout", "AbortError");
        return outcome("INVALID", { reasonCode: "INVALID_PATTERN" });
      },
      status: async () => {
        throw new ApiError(404, "not found");
      },
    };
    const store = new ClaimStore("sess", transport, memoryStorage());
    store.claim("gc1");
    await flush();
    assert.equal(store.get("gc1").phase, "checking", "a timeout is never treated as a rejection");
    mock.timers.tick(RECHECK_BACKOFF_MS[0]);
    await flush();
    await flush();
    assert.equal(sentIds.length, 2);
    assert.equal(sentIds[0], sentIds[1]);
    assert.equal(store.get("gc1").phase, "invalid");
    assert.equal(store.get("gc1").reasonCode, "INVALID_PATTERN");
    store.dispose();
  } finally {
    mock.timers.reset();
  }
});

test("claim: a definitive 4xx is a retryable failure; socket results match by attempt id", async () => {
  const transport: ClaimTransport = {
    submit: async () => {
      throw new ApiError(400, "Game is not accepting claims");
    },
    status: async () => outcome("PENDING"),
  };
  const store = new ClaimStore("sess", transport, memoryStorage());
  store.claim("gc1");
  await flush();
  assert.equal(store.get("gc1").phase, "failed");
  assert.equal(store.get("gc1").retryAllowed, true);

  const transport2: ClaimTransport = { submit: async () => outcome("CHECKING"), status: async () => outcome("CHECKING") };
  const store2 = new ClaimStore("sess", transport2, memoryStorage());
  store2.claim("gc2");
  await flush();
  const attemptId = store2.get("gc2").claimAttemptId;
  store2.applyInvalid({ gameCartelaId: null, claimAttemptId: attemptId, reasonCode: "INVALID_LATE_CLAIM" });
  assert.equal(store2.get("gc2").phase, "invalid");
  store.dispose();
  store2.dispose();
});

test("claim: a new chain round lets settled cards claim again", async () => {
  const store = new ClaimStore("sess", { submit: async () => outcome("VALID"), status: async () => outcome("VALID") }, memoryStorage());
  store.claim("gc1");
  await flush();
  assert.equal(store.get("gc1").phase, "valid");
  assert.equal(store.claim("gc1"), false);
  store.resetRound();
  assert.equal(store.get("gc1").phase, "idle");
  assert.equal(store.claim("gc1"), true);
  store.dispose();
});

test("claim: persisted attempts resume after reload", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const storage = memoryStorage();
    storage.setItem("fb_claim_attempt:sess:gc9", "attempt-9");
    const checked: string[] = [];
    const store = new ClaimStore(
      "sess",
      { submit: async () => outcome("CHECKING"), status: async (_s, id) => (checked.push(id), outcome("VALID")) },
      storage,
    );
    store.resumePersisted();
    assert.equal(store.get("gc9").phase, "checking");
    mock.timers.tick(RECHECK_BACKOFF_MS[0]);
    await flush();
    assert.deepEqual(checked, ["attempt-9"]);
    assert.equal(store.get("gc9").phase, "valid");
    store.dispose();
  } finally {
    mock.timers.reset();
  }
});

// ---------- registration rules ----------

test("registration limits and cost mirror the backend", () => {
  assert.equal(remainingCartelaSlots(null, 3), Number.POSITIVE_INFINITY);
  assert.equal(remainingCartelaSlots(5, 3), 2);
  assert.equal(remainingCartelaSlots(5, 9), 0);

  const base = { entryFee: 10, isFreeGame: false, bonusCartelas: 0, isBigGame: false, payWithTickets: false, tickets: 0 };
  assert.equal(registrationCost({ ...base, count: 3 }).cashCost, 30);
  assert.deepEqual(registrationCost({ ...base, count: 3, bonusCartelas: 2 }), { cashCost: 10, bonusUsed: 2, ticketsUsed: 0, ticketShortfall: 0 });
  assert.equal(registrationCost({ ...base, count: 3, isFreeGame: true }).cashCost, 0);
  assert.equal(registrationCost({ ...base, count: 3, isBigGame: true, payWithTickets: true, tickets: 2 }).ticketShortfall, 1);
});

test("sampleWithoutReplacement is unique and bounded", () => {
  const items = Array.from({ length: 20 }, (_, i) => i);
  const picked = sampleWithoutReplacement(items, 5);
  assert.equal(new Set(picked).size, 5);
  assert.equal(sampleWithoutReplacement(items, 50).length, 20);
});

test("buildPickerItems marks mine / taken / held from registration state", () => {
  const items = buildPickerItems(
    [{ id: "a", cartelaNumber: 1 }, { id: "b", cartelaNumber: 2 }, { id: "c", cartelaNumber: 3 }, { id: "d", cartelaNumber: 4 }],
    {
      sessionId: "s",
      cartelas: [
        { cartelaId: "b", cartelaNumber: 2, owner: "OTHER", status: "REGISTERED" },
        { cartelaId: "c", cartelaNumber: 3, owner: "RESERVED_OTHER", status: "RESERVED" },
      ],
      myCartelaIds: ["d"],
      entryFee: 10,
      maxCartelasPerPlayer: null,
      remainingFreeCartelas: null,
      registeredCartelasCount: 2,
    },
    [],
  );
  assert.deepEqual(items.map((i) => i.state), ["available", "taken", "held", "mine"]);
});

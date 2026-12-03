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
  sort: Partial<Entry["sort"]>,
  status = "REGISTERED",
): Entry {
  return {
    id,
    cartela: { cartelaNumber, status },
    sort: {
      hasLocalPatternComplete: false,
      isOneAway: false,
      missingCellCount: 10,
      completedClassicLineCount: 0,
      markedCount: 1,
      ...sort,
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
    sortArenaEntries(list).map((e) => e.id),
    ["done", "one", "two", "three", "far-a", "far-b"],
  );
});

test("SMART sort: ties break on marked count then cartela number", () => {
  const list = [
    entry("b", 20, { missingCellCount: 2, markedCount: 5 }),
    entry("a", 10, { missingCellCount: 2, markedCount: 5 }),
    entry("c", 30, { missingCellCount: 2, markedCount: 8 }),
  ];
  assert.deepEqual(sortArenaEntries(list).map((e) => e.id), ["c", "a", "b"]);
});

test("SMART sort: winners lead and blocked cards sink in every phase", () => {
  const list = [
    entry("blocked", 1, { hasLocalPatternComplete: true }, "BLOCKED"),
    entry("winner", 2, { hasLocalPatternComplete: true }, "WINNER"),
    entry("live", 3, { missingCellCount: 3 }),
  ];
  assert.deepEqual(sortArenaEntries(list).map((e) => e.id), ["winner", "live", "blocked"]);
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

import { chainInterRoundResults, normalizeChainPlayableCartelas } from "../features/games/chain-round-results";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import { CartelaPickerGrid } from "../features/cartelas/components/cartela-picker-grid";
import {
  affordableCartelaCount,
  buildPickerBatch,
  createShuffledDeck,
  nextShuffledDeckWindow,
  PICKER_BATCH_SIZE,
  sliceShuffledDeckWindow,
} from "../features/cartelas/registration-rules";
import type { SessionWinnerResult } from "../features/games/games.types";

function winner(gameCartelaId: string, cartelaNumber: number): SessionWinnerResult {
  return {
    gameCartelaId,
    cartelaId: `c-${cartelaNumber}`,
    cartelaNumber,
    isMine: false,
    amount: 100,
    matrix: [],
    winningCellIndices: [],
    winningBallCellIndex: null,
    lastCalledNumber: null,
  };
}

test("inter-round results keep only the finished round's winners", () => {
  const rows = [winner("g1", 69), winner("g2", 12)];
  assert.deepEqual(
    chainInterRoundResults(rows, { winners: [{ cartelaId: "g1", cartelaNumber: 69 }] }).map((r) => r.cartelaNumber),
    [69],
  );
  assert.deepEqual(
    chainInterRoundResults(rows, { winners: [{ cartelaNumber: 12 }] }).map((r) => r.gameCartelaId),
    ["g2"],
  );
  assert.equal(chainInterRoundResults(rows, null).length, 2);
});

test("earlier chain-round winners become playable again; blocked stays blocked", () => {
  const cards = [{ status: "WINNER" as const }, { status: "BLOCKED" as const }, { status: "REGISTERED" as const }];
  const playing = { isChainGame: true, status: "PLAYING" as const, roundIndex: 2 };
  assert.deepEqual(
    normalizeChainPlayableCartelas(cards, playing).map((c) => c.status),
    ["REGISTERED", "BLOCKED", "REGISTERED"],
  );
  // Round 1, or a live winner window, keeps WINNER.
  assert.equal(normalizeChainPlayableCartelas(cards, { ...playing, roundIndex: 1 })[0].status, "WINNER");
  assert.equal(normalizeChainPlayableCartelas(cards, { ...playing, status: "WINNER_WINDOW" })[0].status, "WINNER");
  assert.equal(normalizeChainPlayableCartelas(cards, { ...playing, isChainGame: false })[0].status, "WINNER");
});

test("affordable cartelas: wallet / fee plus bonus, tickets for Big Game, unlimited when free", () => {
  const base = {
    walletBalance: 250,
    entryFee: 100,
    category: "NORMAL",
    isFreeGame: false,
    bonusCartelas: 1,
    isBigGame: false,
    payWithTickets: false,
    tickets: 0,
  };
  assert.equal(affordableCartelaCount(base), 3);
  assert.equal(affordableCartelaCount({ ...base, category: "CHAIN_GAME" }), 2);
  assert.equal(affordableCartelaCount({ ...base, isBigGame: true, payWithTickets: true, tickets: 4 }), 4);
  assert.equal(affordableCartelaCount({ ...base, isFreeGame: true }), Number.POSITIVE_INFINITY);
  assert.equal(affordableCartelaCount({ ...base, walletBalance: null }), Number.POSITIVE_INFINITY);
});

test("picker shows 300 at a time and search spans the whole catalog", () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({ id: `c${i + 1}`, cartelaNumber: i + 1 }));
  const shuffled = [...items].reverse().map((i) => i.id);
  const first = buildPickerBatch(items, shuffled, "", PICKER_BATCH_SIZE);
  assert.equal(first.visible.length, 300);
  assert.equal(first.visible[0].cartelaNumber, 1000);
  assert.equal(first.hasMore, true);
  const all = buildPickerBatch(items, shuffled, "", 1200);
  assert.equal(all.visible.length, 1000);
  assert.equal(all.hasMore, false);
  const search = buildPickerBatch(items, shuffled, "99", PICKER_BATCH_SIZE);
  assert.deepEqual(search.visible.slice(0, 3).map((i) => i.cartelaNumber), [99, 990, 991]);
  assert.equal(search.hasMore, false);
});

test("shuffle cycles through other unseen 300-card slices and CartelaPickerGrid renders only 300 by default", () => {
  const items = Array.from({ length: 1000 }, (_, i) => ({
    id: `c${i + 1}`,
    cartelaNumber: i + 1,
    state: "available" as const,
  }));

  const deck0 = createShuffledDeck(items);
  const batch0 = sliceShuffledDeckWindow(deck0, PICKER_BATCH_SIZE);
  assert.equal(batch0.length, 300);

  const deck1 = nextShuffledDeckWindow(deck0, items, PICKER_BATCH_SIZE);
  const batch1 = sliceShuffledDeckWindow(deck1, PICKER_BATCH_SIZE);
  assert.equal(batch1.length, 300);
  const set0 = new Set(batch0);
  assert.equal(batch1.some((id) => set0.has(id)), false, "first shuffle should show 300 other cartelas");

  const deck2 = nextShuffledDeckWindow(deck1, items, PICKER_BATCH_SIZE);
  const batch2 = sliceShuffledDeckWindow(deck2, PICKER_BATCH_SIZE);
  assert.equal(batch2.length, 300);
  const seen01 = new Set([...batch0, ...batch1]);
  assert.equal(batch2.some((id) => seen01.has(id)), false, "second shuffle should show 300 more unseen cartelas");

  // Final partial tail: remaining 100 unseen cards must still be included in batch 3
  const deck3 = nextShuffledDeckWindow(deck2, items, PICKER_BATCH_SIZE);
  const batch3 = sliceShuffledDeckWindow(deck3, PICKER_BATCH_SIZE);
  assert.equal(batch3.length, 300);
  const seen012 = new Set([...batch0, ...batch1, ...batch2]);
  const remaining100 = items.map((i) => i.id).filter((id) => !seen012.has(id));
  const batch3Set = new Set(batch3);
  assert.equal(remaining100.every((id) => batch3Set.has(id)), true, "tail unseen cards appear before recycling");

  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;
  const gridHtml = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(CartelaPickerGrid, {
        items,
        selectedIds: new Set<string>(),
        shuffledIds: batch0,
        onToggleSelect: () => {},
        onHoldPreview: () => {},
      }),
    ),
  );
  // 300 items / 8 columns = 38 rows × 40px = 1520px (not 125 rows × 40px = 5000px for 1000 items)
  assert.match(gridHtml, /style="height:1520px"/);
});

import { resolveSocketUrl } from "../config/app-config";

test("socket URL follows the page's security level and falls back to the API URL", () => {
  assert.equal(resolveSocketUrl("http://api.example.com", undefined, "https:"), "https://api.example.com");
  assert.equal(resolveSocketUrl("ws://api.example.com", undefined, "https:"), "wss://api.example.com");
  assert.equal(resolveSocketUrl(undefined, "https://api.example.com", "https:"), "https://api.example.com");
  assert.equal(resolveSocketUrl("http://localhost:4000", undefined, "http:"), "http://localhost:4000");
});

import { markTerminalSeen, resolveGameEndAnchorMs } from "../features/games/next-game-advance";
import { resolveClosingStall } from "../features/games/hooks/use-closing-reconcile";
import { parseNumberCalled } from "../lib/socket/socket-payloads";

test("review hold anchors on finishedAt, else when the end was first seen — never on stale updatedAt", () => {
  const seen = markTerminalSeen("end-1", 5_000_000);
  assert.equal(markTerminalSeen("end-1", 9_999_999), seen, "first sighting is kept");
  assert.equal(resolveGameEndAnchorMs({ finishedAt: null }, seen), 5_000_000);
  assert.equal(
    resolveGameEndAnchorMs({ finishedAt: "2026-01-01T00:00:00.000Z" }, seen),
    Date.parse("2026-01-01T00:00:00.000Z"),
  );
  const stale = session("end-2", "CANCELLED", { updatedAt: "2020-01-01T00:00:00.000Z" });
  const deadline = resolveAdvanceDeadline(stale, 60, 7_000_000);
  assert.equal(deadline, new Date(7_000_000 + CANCELLED_ADVANCE_SECONDS * 1000).toISOString());
});

test("closing stall: expired winner window, expired final grace, ended chain pause", () => {
  const now = Date.parse("2026-01-01T00:01:00.000Z");
  const past = "2026-01-01T00:00:30.000Z";
  const future = "2026-01-01T00:02:00.000Z";
  const base = { isChainGame: false, roundPausedUntil: null, noWinnerGraceEndsAt: null, nextAutoCallAt: null };
  assert.equal(resolveClosingStall({ ...base, status: "WINNER_WINDOW" }, past, now), "winnerWindow");
  assert.equal(resolveClosingStall({ ...base, status: "WINNER_WINDOW" }, future, now), null);
  assert.equal(resolveClosingStall({ ...base, status: "PLAYING", noWinnerGraceEndsAt: past }, null, now), "noWinnerGrace");
  assert.equal(
    resolveClosingStall({ ...base, status: "PLAYING", isChainGame: true, roundPausedUntil: past }, null, now),
    "chainPause",
  );
  assert.equal(
    resolveClosingStall(
      { ...base, status: "PLAYING", isChainGame: true, roundPausedUntil: past, nextAutoCallAt: future },
      null,
      now,
    ),
    null,
    "calling resumed",
  );
  assert.equal(resolveClosingStall({ ...base, status: "FINISHED" }, past, now), null);
});

test("ball 75 carries the final claim grace", () => {
  const ev = parseNumberCalled({
    sessionId: "s1",
    letter: "O",
    number: 75,
    order: 75,
    nextAutoCallAt: null,
    noWinnerGraceEndsAt: "2026-01-01T00:00:10.000Z",
    noWinnerReason: "ALL_NUMBERS_CALLED",
  });
  assert.equal(ev?.noWinnerGraceEndsAt, "2026-01-01T00:00:10.000Z");
  assert.equal(ev?.noWinnerReason, "ALL_NUMBERS_CALLED");
});

import { mergeRoundWinnerRows, orderWinnerResults } from "../features/games/chain-round-results";

test("round winners: a stale mid-window row gets the round share and the rest are reported missing", () => {
  // Fetched during the winner window: only the first claimer, split from the whole-chain pool.
  const stale = [{ ...winner("g5", 3457), amount: 3000, isMine: true }];
  const round = {
    winners: [226, 787, 1003, 1596, 3457, 4819, 8890].map((n) => ({
      cartelaId: n === 3457 ? "g5" : undefined,
      cartelaNumber: n,
      amount: "142.86",
    })),
  };
  const merged = mergeRoundWinnerRows(stale, round);
  assert.equal(merged.results.length, 1);
  assert.equal(merged.results[0].amount, 142.86);
  assert.deepEqual(merged.missingNumbers, [226, 787, 1003, 1596, 4819, 8890]);

  const full = round.winners.map((w, i) => winner(`g${i}`, w.cartelaNumber));
  const complete = mergeRoundWinnerRows([...full, winner("old", 51)], round);
  assert.equal(complete.results.length, 7, "rows of another round are dropped");
  assert.ok(complete.results.every((r) => r.amount === 142.86));
  assert.deepEqual(complete.missingNumbers, []);
});

test("winners pager order: my cards first, then by cartela number", () => {
  const rows = [winner("a", 900), { ...winner("b", 500), isMine: true }, winner("c", 12), { ...winner("d", 700), isMine: true }];
  assert.deepEqual(orderWinnerResults(rows).map((r) => r.cartelaNumber), [500, 700, 12, 900]);
});

test("SMART sort: winners above a ready card; several winners follow the remains order", () => {
  const list = [
    entry("ready", 1, { hasLocalPatternComplete: true, missingCellCount: 0 }),
    entry("w-far", 2, { missingCellCount: 9 }, "WINNER"),
    entry("blocked", 3, { hasLocalPatternComplete: true }, "BLOCKED"),
    entry("w-done", 4, { hasLocalPatternComplete: true, missingCellCount: 0 }, "WINNER"),
    entry("two-left", 5, { missingCellCount: 2 }),
  ];
  assert.deepEqual(sortArenaEntries(list).map((e) => e.id), ["w-done", "w-far", "ready", "two-left", "blocked"]);
});

import { mapSession, mergeSessionViews } from "../features/games/games.mappers";
import { shouldHoldFollowedSession } from "../features/games/hooks/use-active-session";

test("follow gate holds an in-progress live session while waiting for Round 3 terminal confirmation", () => {
  assert.equal(
    shouldHoldFollowedSession({
      session: { id: "g1", status: "WINNER_WINDOW" },
      candidateId: "g2",
      dismissed: false,
      missingFromOps: true,
      missingGraceTimedOut: false,
    }),
    true,
    "WINNER_WINDOW missing from operations holds until terminal state or grace timeout",
  );
  assert.equal(
    shouldHoldFollowedSession({
      session: { id: "g1", status: "PLAYING" },
      candidateId: "g2",
      dismissed: false,
      missingFromOps: true,
      missingGraceTimedOut: true,
    }),
    false,
    "switches to next candidate after grace timeout expires",
  );
  assert.equal(
    shouldHoldFollowedSession({
      session: { id: "g1", status: "FINISHED" },
      candidateId: "g2",
      dismissed: false,
      missingFromOps: true,
      missingGraceTimedOut: true,
    }),
    true,
    "terminal session always holds until explicitly dismissed",
  );
  assert.equal(
    shouldHoldFollowedSession({
      session: { id: "g1", status: "FINISHED" },
      candidateId: "g2",
      dismissed: true,
      missingFromOps: true,
      missingGraceTimedOut: false,
    }),
    false,
  );
});

test("mapSession and mergeSessionViews preserve roundPrizeAmount and roundResults across partial updates", () => {
  const existing = mapSession({
    id: "chain-1",
    category: "CHAIN_GAME",
    status: "WINNER_WINDOW",
    entryFee: 10,
    prizeAmount: 1000,
    roundPrizeAmount: 400,
    roundCount: 3,
    roundIndex: 3,
    roundResults: [
      { roundIndex: 1, state: "WON", outcome: "WON", prizeAmount: 300, winners: [{ cartelaNumber: 12 }] },
      { roundIndex: 2, state: "WON", outcome: "WON", prizeAmount: 300, winners: [{ cartelaNumber: 34 }] },
    ],
  });
  assert.equal(existing?.roundPrizeAmount, 400);

  const partialFinished = mapSession({
    id: "chain-1",
    category: "CHAIN_GAME",
    status: "FINISHED",
    entryFee: 10,
    prizeAmount: 1000,
    roundCount: 3,
    roundIndex: 3,
    winnerResults: [],
  });
  assert.equal(partialFinished?.roundPrizeAmount, undefined, "omitted roundPrizeAmount does not mimic whole pool");

  const merged = mergeSessionViews(existing, partialFinished);
  assert.equal(merged?.status, "FINISHED");
  assert.equal(merged?.roundPrizeAmount, 400, "preserves prior roundPrizeAmount over partial FINISHED view");
  assert.equal(merged?.roundResults?.length, 2, "preserves prior roundResults when partial payload omits them");
});

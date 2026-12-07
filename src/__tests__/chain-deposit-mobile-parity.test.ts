import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import {
  isStaleChainRoundEvent,
  mergeRoundWinnerRows,
  terminalChainRoundState,
} from "../features/games/chain-round-results";
import { mergeSessionViews } from "../features/games/games.mappers";
import {
  resolveChainFinalRoundsView,
  type AllRoundsWinnerGroup,
} from "../features/games/winner-results-display";
import { RoundFinishedBanner } from "../features/games/components/arena/round-finished-banner";
import type { GameSession, SessionWinnerResult } from "../features/games/games.types";
import {
  isOwnCreditedDeposit,
  isOwnDuplicateDeposit,
  isReplayedDeposit,
  REPLAY_MIN_AGE_MS,
} from "../features/wallet/domain/deposit-duplicate";

const IntlProvider = NextIntlClientProvider as unknown as React.ComponentType<{
  locale: string;
  messages: typeof enMessages;
  children?: React.ReactNode;
}>;

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(React.createElement(IntlProvider, { locale: "en", messages: enMessages }, element));
}

function winner(cartelaNumber: number, overrides: Partial<SessionWinnerResult> = {}): SessionWinnerResult {
  return {
    gameCartelaId: `gc-${cartelaNumber}`,
    cartelaId: `c-${cartelaNumber}`,
    cartelaNumber,
    isMine: false,
    amount: 100,
    matrix: [],
    winningCellIndices: [],
    completedPatterns: [],
    winningBallCellIndex: null,
    lastCalledNumber: null,
    ...overrides,
  } as SessionWinnerResult;
}

function group(roundIndex: number, winnerResults: SessionWinnerResult[] = []): AllRoundsWinnerGroup {
  return {
    roundIndex,
    roundCount: 3,
    status: "FINISHED",
    outcome: "WON",
    isForfeited: false,
    gameRuleKey: null,
    gameRuleName: null,
    prizeAmount: 100,
    winnerResults,
    pendingNumbers: [],
  };
}

describe("Chain game — mobile parity", () => {
  it("C5: ignores chain round events once the session is terminal or for the final round", () => {
    const event = { finishedRoundIndex: 2, roundCount: 3 };
    assert.equal(isStaleChainRoundEvent({ status: "PLAYING" }, event), false);
    assert.equal(isStaleChainRoundEvent({ status: "WINNER_WINDOW" }, event), false);
    assert.equal(isStaleChainRoundEvent({ status: "FINISHED" }, event), true);
    assert.equal(isStaleChainRoundEvent({ status: "NO_WINNER" }, event), true);
    assert.equal(isStaleChainRoundEvent({ status: "PLAYING" }, { finishedRoundIndex: 3, roundCount: 3 }), true);
    // `chain:round_started` carries no finishedRoundIndex.
    assert.equal(isStaleChainRoundEvent({ status: "PLAYING" }, { finishedRoundIndex: null, roundCount: 3 }), false);
  });

  it("C4: a terminal merged session never keeps a stale inter-round pause", () => {
    const pausedUntil = new Date(Date.now() + 60_000).toISOString();
    const ops = { id: "s1", status: "FINISHED", isChainGame: true, roundIndex: 3, roundPausedUntil: pausedUntil } as GameSession;
    const detail = { id: "s1", status: "PLAYING", isChainGame: true, roundIndex: 3, roundPausedUntil: pausedUntil } as GameSession;
    assert.equal(mergeSessionViews(ops, detail)?.roundPausedUntil, null);
    const live = { ...detail, status: "PLAYING" } as GameSession;
    assert.equal(mergeSessionViews(live, detail)?.roundPausedUntil, pausedUntil);
  });

  it("C3: [R1, R2] is never shown as the final list while Round 3 is missing", () => {
    const partial = [group(1), group(2)];
    const waiting = resolveChainFinalRoundsView({ groups: partial, finalRoundIndex: 3, waitExpired: false });
    assert.deepEqual(waiting, { groups: [], awaitingFinal: true, finalMissing: false });
    const expired = resolveChainFinalRoundsView({ groups: partial, finalRoundIndex: 3, waitExpired: true });
    assert.deepEqual(expired, { groups: [], awaitingFinal: false, finalMissing: true });
    const full = [...partial, group(3)];
    const ready = resolveChainFinalRoundsView({ groups: full, finalRoundIndex: 3, waitExpired: true });
    assert.equal(ready.groups.length, 3);
    assert.equal(ready.awaitingFinal || ready.finalMissing, false);
  });

  it("C6: inter-round rows are kept when the event's winner list matches no row", () => {
    const rows = [winner(77)];
    const merged = mergeRoundWinnerRows(rows, { winners: [{ cartelaNumber: 12 }] }, null, {
      allowMismatchedFallback: true,
    });
    assert.deepEqual(merged.results.map((r) => r.cartelaNumber), [77]);
    assert.deepEqual(merged.missingNumbers, []);
  });

  it("C7: terminal rounds without data are labelled from the session outcome, not a lagging round index", () => {
    // FINISHED: every round was won, even if currentRound still says 2.
    assert.equal(terminalChainRoundState("FINISHED", 3, 2, false), "WON");
    // NO_WINNER in round 3: rounds 1–2 won, round 3 forfeited.
    assert.equal(terminalChainRoundState("NO_WINNER", 2, 3, false), "WON");
    assert.equal(terminalChainRoundState("NO_WINNER", 3, 3, false), "FORFEITED");
    assert.equal(terminalChainRoundState("NO_WINNER", 3, 3, true), "WON");
  });

  it("C8: chain final banner reads 'Game finished' and sums my winnings across every round", () => {
    const html = render(
      React.createElement(RoundFinishedBanner, {
        results: [winner(30)],
        isChainGame: true,
        myChainTotal: 350,
      }),
    );
    assert.match(html, /Game finished · You won! \+/);
    assert.match(html, /350/);

    const notMine = render(
      React.createElement(RoundFinishedBanner, { results: [winner(30, { isMine: true })], isChainGame: true, myChainTotal: 0 }),
    );
    assert.match(notMine, /Game finished/);
    assert.doesNotMatch(notMine, /You won/);

    const single = render(React.createElement(RoundFinishedBanner, { results: [winner(5)] }));
    assert.match(single, /Round finished/);
  });
});

describe("Deposit — mobile parity", () => {
  it("D2: the user's own pending reference is not treated as someone else's duplicate", () => {
    const recent = [
      { provider: "TELEBIRR" as const, transactionRef: "DGS1BJ2WJ3", status: "PENDING" },
      { provider: "CBE" as const, transactionRef: "FT1234567890", status: "REJECTED" },
    ];
    assert.equal(isOwnDuplicateDeposit("TELEBIRR", "dgs1bj2wj3", null, recent), true);
    // Rejected deposits are not resumable by the backend: still blocked.
    assert.equal(isOwnDuplicateDeposit("CBE", "FT1234567890", null, recent), false);
    // Other user's reference (not in my deposits, not my saved attempt).
    assert.equal(isOwnDuplicateDeposit("TELEBIRR", "DZZZ999999", null, recent), false);
    // Saved verification attempt (automatic mode, no deposit row yet).
    assert.equal(
      isOwnDuplicateDeposit("TELEBIRR", "DZZZ999999", { provider: "TELEBIRR", transactionRef: "dzzz999999" }, []),
      true,
    );
    // Same reference but different provider is not mine.
    assert.equal(isOwnDuplicateDeposit("AWASH", "DGS1BJ2WJ3", null, recent), false);
  });

  it("an own APPROVED reference is already credited, not resumable", () => {
    const recent = [{ provider: "TELEBIRR" as const, transactionRef: "DGS1BJ2WJ3", status: "APPROVED" }];
    assert.equal(isOwnDuplicateDeposit("TELEBIRR", "dgs1bj2wj3", null, recent), false);
    assert.equal(isOwnCreditedDeposit("TELEBIRR", "dgs1bj2wj3", recent), true);
    assert.equal(isOwnCreditedDeposit("CBE", "dgs1bj2wj3", recent), false);
  });

  it("an APPROVED answer for an earlier deposit is a replay, not a new credit", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    const fresh = { id: "new", status: "APPROVED", createdAt: new Date(now + 2_000).toISOString() };
    const known = { id: "d1", status: "APPROVED", createdAt: new Date(now - 60_000).toISOString() };
    const old = { id: "d2", status: "APPROVED", createdAt: new Date(now - REPLAY_MIN_AGE_MS - 1).toISOString() };
    const ctx = { submittedAtMs: now, knownDepositIds: new Set(["d1"]) };
    assert.equal(isReplayedDeposit(fresh, ctx), false);
    assert.equal(isReplayedDeposit(known, ctx), true);
    assert.equal(isReplayedDeposit(old, ctx), true);
    // A pending replay keeps its own "submitted" handling.
    assert.equal(isReplayedDeposit({ ...known, status: "PENDING" }, ctx), false);
    // Small clock skew on a fresh approval never counts as a replay.
    assert.equal(isReplayedDeposit({ ...fresh, createdAt: new Date(now - 90_000).toISOString() }, ctx), false);
  });
});

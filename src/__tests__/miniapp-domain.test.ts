import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCartelaRule } from "../features/games/cartela-pattern-evaluator";
import {
  GAME_RULE_CATALOG,
  getLocalizedRuleName,
  normalizeRuleKey,
} from "../features/games/patterns/game-rule-catalog";
import { resolveLivePresentationPhase } from "../features/games/live-presentation-phase";
import { parseEthiopianSmsReceipt } from "../features/wallet/smart-sms-parser";
import type { GameSession } from "../features/games/games.types";

test("GAME_RULE_CATALOG covers all 40+ rules and evaluates every sample pattern as complete", () => {
  assert.ok(GAME_RULE_CATALOG.length >= 40, `Expected >= 40 rules, got ${GAME_RULE_CATALOG.length}`);

  for (const entry of GAME_RULE_CATALOG) {
    assert.ok(entry.samples.length > 0, `Rule ${entry.key} missing preview sample`);
    for (const sample of entry.samples) {
      const res = evaluateCartelaRule("test-card", new Set(sample.cells), entry.key);
      assert.equal(
        res.hasLocalPatternComplete,
        true,
        `Rule ${entry.key} (${sample.label}) failed to evaluate its own preview cells as complete`,
      );
    }
  }
});

test("evaluateCartelaRule respects non-overlap & 1-away lookahead", () => {
  // MIX_04 = BIG_T + 2 non-overlapping 2x2 squares.
  // Upright Big T: top row [0..4] + middle col [7, 12, 17, 22]
  // Two non-overlapping squares: [15,16,20,21] and [18,19,23,24]
  const almostComplete = new Set([0, 1, 2, 3, 4, 7, 12, 17, 22, 15, 16, 20, 21, 18, 19, 23]);
  const oneAwayEval = evaluateCartelaRule("c1", almostComplete, "MIX_04");
  assert.equal(oneAwayEval.hasLocalPatternComplete, false);
  assert.equal(oneAwayEval.isOneAway, true);
  assert.ok(oneAwayEval.oneAwayCellIndices.includes(24));

  almostComplete.add(24);
  const winEval = evaluateCartelaRule("c1", almostComplete, "MIX_04");
  assert.equal(winEval.hasLocalPatternComplete, true);
});

test("evaluateCartelaRule enforces FREE-free constraint on ONE_LINE_WITHOUT_FREE", () => {
  // Middle row [10, 11, 12, 13, 14] touches FREE so must NOT satisfy ONE_LINE_WITHOUT_FREE
  const middleRowOnly = evaluateCartelaRule("c2", new Set([10, 11, 12, 13, 14]), "ONE_LINE_WITHOUT_FREE");
  assert.equal(middleRowOnly.hasLocalPatternComplete, false);

  // Top row [0, 1, 2, 3, 4] avoids FREE and must win
  const topRow = evaluateCartelaRule("c2", new Set([0, 1, 2, 3, 4]), "ONE_LINE_WITHOUT_FREE");
  assert.equal(topRow.hasLocalPatternComplete, true);
});

test("normalizeRuleKey & localized rule names resolve across 4 locales", () => {
  assert.equal(normalizeRuleKey("FOUR_ANGLES_TWO_SQUARES-S3"), "FOUR_ANGLES_TWO_SQUARES");
  assert.equal(getLocalizedRuleName("FULL_HOUSE", "en"), "Full house");
  assert.equal(getLocalizedRuleName("FULL_HOUSE", "am"), "ሙሉ ቤት");
  assert.equal(getLocalizedRuleName("FULL_HOUSE", "ti"), "ሙሉእ ገዛ");
});

test("resolveLivePresentationPhase handles all 11 lifecycle phases deterministically", () => {
  const baseGame: GameSession = {
    id: "sess-1",
    status: "READY",
    entryFee: 20,
    prizePool: 500,
    registrationOpen: true,
    calledNumbersCount: 0,
  };

  assert.equal(
    resolveLivePresentationPhase({ game: null, calledNumbersCount: 0 }),
    "noActiveGame",
  );
  assert.equal(
    resolveLivePresentationPhase({ game: baseGame, calledNumbersCount: 0 }),
    "registrationOpen",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, registrationOpen: false },
      calledNumbersCount: 0,
    }),
    "preparingGame",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "PLAYING", calledNumbersCount: 0 },
      calledNumbersCount: 0,
    }),
    "liveWaitingFirstBall",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "PLAYING", calledNumbersCount: 3 },
      calledNumbersCount: 3,
    }),
    "liveCalling",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: {
        ...baseGame,
        status: "PLAYING",
        isChainGame: true,
        roundPausedUntil: new Date(Date.now() + 10_000).toISOString(),
      },
      calledNumbersCount: 5,
    }),
    "interRoundPause",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "WINNER_WINDOW" },
      calledNumbersCount: 10,
    }),
    "winnerWindow",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "CHECKING" },
      calledNumbersCount: 10,
    }),
    "checking",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "FINISHED" },
      calledNumbersCount: 10,
    }),
    "review",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "CANCELLED", cancelledReason: "no_players" },
      calledNumbersCount: 0,
    }),
    "noPlayersJoined",
  );
  assert.equal(
    resolveLivePresentationPhase({
      game: { ...baseGame, status: "CANCELLED", cancelledReason: "admin" },
      calledNumbersCount: 0,
    }),
    "cancelled",
  );
});

test("parseEthiopianSmsReceipt extracts Telebirr and CBE refs and ETB amounts", () => {
  const telebirr = parseEthiopianSmsReceipt(
    "You have transferred ETB 150.50 via Telebirr. Txn ID: CC8899XY12",
  );
  assert.equal(telebirr.provider, "TELEBIRR");
  assert.equal(telebirr.transactionId, "CC8899XY12");
  assert.equal(telebirr.amount, 150.5);

  const cbe = parseEthiopianSmsReceipt(
    "Your account has been debited ETB 250.00 Ref FT26152ZN0XY via CBE.",
  );
  assert.equal(cbe.provider, "CBE");
  assert.equal(cbe.transactionId, "FT26152ZN0XY");
  assert.equal(cbe.amount, 250);
});

import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMatrixFromColumns,
  normalizeChainRound,
  normalizeWinnerResult,
} from "../features/games/games.api";
import {
  normalizeCatalogResponse,
  normalizeMyCartela,
} from "../features/cartelas/cartelas.api";
import { normalizeBingoClaimResponse } from "../features/claims/claims.api";

test("normalizeCatalogResponse handles both unpaged arrays and paged { items, nextCursor, total }", () => {
  const unpaged = normalizeCatalogResponse([
    { id: "c1", number: 1 },
    { id: "c2", number: 2 },
  ]);
  assert.equal(unpaged.items.length, 2);
  assert.equal(unpaged.items[0].cartelaNumber, 1);
  assert.equal(unpaged.nextCursor, null);

  const paged = normalizeCatalogResponse({
    items: [{ id: "c10", number: 10 }],
    nextCursor: "cursor-10",
    total: 200,
  });
  assert.equal(paged.items[0].id, "c10");
  assert.equal(paged.items[0].cartelaNumber, 10);
  assert.equal(paged.nextCursor, "cursor-10");
  assert.equal(paged.total, 200);
});

test("normalizeMyCartela maps nested cartela.{number,b,i,n,g,o} and BLOCKED metadata", () => {
  const cartela = normalizeMyCartela(
    {
      id: "gc-55",
      cartelaId: "c-55",
      status: "BLOCKED",
      isWinner: false,
      blockReason: "Invalid claim",
      activeNumberWhenBlocked: 44,
      paymentSource: "BONUS_CARTELA",
      cartela: {
        id: "c-55",
        number: 55,
        b: [1, 2, 3, 4, 5],
        i: [16, 17, 18, 19, 20],
        n: [31, 32, null, 34, 35],
        g: [46, 47, 48, 49, 50],
        o: [61, 62, 63, 64, 65],
      },
    },
    "sess-1",
  );

  assert.equal(cartela.id, "gc-55");
  assert.equal(cartela.cartelaId, "c-55");
  assert.equal(cartela.cartelaNumber, 55);
  assert.equal(cartela.status, "BLOCKED");
  assert.equal(cartela.blockReason, "Invalid claim");
  assert.equal(cartela.activeNumberWhenBlocked, 44);
  assert.equal(cartela.matrix[2][2], 0);
  assert.equal(cartela.matrix[0][0], 1);
});

test("normalizeBingoClaimResponse unwraps nested claim.status and completedPatterns.cellIndexes", () => {
  const res = normalizeBingoClaimResponse(
    {
      claim: {
        id: "cl-1",
        claimAttemptId: "uuid-123",
        status: "VALID",
        reason: null,
      },
      isWinner: true,
      gameStatus: "WINNER_WINDOW",
      winnerWindowEndsAt: "2026-11-24T15:00:05.000Z",
      completedPatterns: [{ key: "ONE_LINE", name: "One Line", cellIndexes: [0, 1, 2, 3, 4] }],
    },
    "uuid-123",
  );

  assert.equal(res.status, "VALID");
  assert.equal(res.claimId, "cl-1");
  assert.equal(res.isWinner, true);
  assert.deepEqual(res.completedPatterns?.[0].cellIndexes, [0, 1, 2, 3, 4]);
});

test("normalizeWinnerResult and normalizeChainRound align with NestJS serializer keys", () => {
  const winner = normalizeWinnerResult({
    gameCartelaId: "gc-9",
    cartelaId: "c-9",
    cartelaNumber: 9,
    isMine: true,
    phoneNumber: "0912****78",
    amount: "750.50",
    winningBallCellIndex: 24,
    lastCalledNumber: 75,
    b: [1, 2, 3, 4, 5],
    i: [16, 17, 18, 19, 20],
    n: [31, 32, null, 34, 35],
    g: [46, 47, 48, 49, 50],
    o: [61, 62, 63, 64, 75],
    completedPatterns: [{ key: "FULL_HOUSE", name: "Full House", cellIndexes: [0, 24] }],
  });

  assert.equal(winner.isMine, true);
  assert.equal(winner.amount, 750.5);
  assert.equal(winner.winningBallCellIndex, 24);
  assert.equal(winner.matrix?.[4][4], 75);
  assert.deepEqual(winner.winningIndices, [0, 24]);

  const round = normalizeChainRound({
    roundIndex: 2,
    gameRuleKey: "FOUR_CORNERS",
    gameRuleName: "Four Corners",
    state: "FORFEITED",
    prizeAmount: "400",
    winners: [],
  });
  assert.equal(round.gameRuleKey, "FOUR_CORNERS");
  assert.equal(round.state, "FORFEITED");
  assert.equal(round.prizeAmount, 400);

  assert.equal(buildMatrixFromColumns({}), undefined);
});

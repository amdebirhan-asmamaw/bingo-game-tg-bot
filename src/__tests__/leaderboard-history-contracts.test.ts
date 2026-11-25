import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeLeaderboardResponse,
  type LeaderboardPeriod,
} from "../features/leaderboard/leaderboard.api";
import {
  normalizeHistoryItem,
  normalizeSessionReplay,
} from "../features/history/history.api";
import { toPaginated } from "../lib/http/pagination";

test("normalizeLeaderboardResponse maps NestJS { entries, me, labelStart, labelEnd } shape", () => {
  const res = normalizeLeaderboardResponse(
    {
      period: "week",
      labelStart: "2026-11-18T00:00:00.000Z",
      labelEnd: "2026-11-24T23:59:59.000Z",
      entries: [
        { rank: 1, userId: "u1", displayName: "Abebe", cartelaWins: 12, gamesWon: 8 },
        { rank: 2, userId: "u2", displayName: "Kebede", cartelaWins: 7, gamesWon: 5 },
      ],
      me: { rank: 14, cartelaWins: 2, gamesWon: 2 },
    },
    "week",
  );

  assert.equal(res.period, "week" as LeaderboardPeriod);
  assert.equal(res.entries.length, 2);
  assert.equal(res.entries[0].displayName, "Abebe");
  assert.equal(res.entries[0].cartelaWins, 12);
  assert.equal(res.entries[0].gamesWon, 8);
  assert.deepEqual(res.me, { rank: 14, cartelaWins: 2, gamesWon: 2 });
  assert.equal(res.labelStart, "2026-11-18T00:00:00.000Z");
});

test("normalizeHistoryItem preserves chain roundResults, blocked cartelas, and rule keys", () => {
  const entry = normalizeHistoryItem({
    id: "sess-chain-1",
    playCode: "CH-99",
    entryFee: "50",
    prizeAmount: "1200",
    status: "FINISHED",
    finishedAt: "2026-11-24T12:00:00.000Z",
    calledNumbersCount: 41,
    gameSlot: {
      name: "Evening Chain",
      category: "CHAIN_GAME",
      gameRule: { key: "ONE_LINE", name: "One Line" },
    },
    myCartelas: [
      {
        id: "gc-1",
        cartelaId: "c-1",
        status: "BLOCKED",
        isWinner: false,
        blockReason: "Premature claim",
        activeNumberWhenBlocked: 33,
        cartela: { number: 105 },
      },
      {
        id: "gc-2",
        cartelaId: "c-2",
        status: "WINNER",
        isWinner: true,
        cartela: { number: 208 },
      },
    ],
    roundResults: [
      {
        roundIndex: 1,
        gameRuleKey: "ONE_LINE",
        gameRuleName: "One Line",
        state: "FINISHED",
        prizeAmount: "600",
        winners: [{ cartelaNumber: 208, isMine: true, amount: "600" }],
      },
      {
        roundIndex: 2,
        gameRuleKey: "FULL_HOUSE",
        gameRuleName: "Full House",
        state: "FORFEITED",
        prizeAmount: "600",
        winners: [],
      },
    ],
  });

  assert.equal(entry.gameRuleKey, "ONE_LINE");
  assert.equal(entry.hasWinningCartela, true);
  assert.equal(entry.myCartelas[0].cartelaNumber, 105);
  assert.equal(entry.myCartelas[0].status, "BLOCKED");
  assert.equal(entry.myCartelas[0].blockReason, "Premature claim");
  assert.equal(entry.myCartelas[0].activeNumberWhenBlocked, 33);
  assert.equal(entry.roundResults?.length, 2);
  assert.equal(entry.roundResults?.[1].state, "FORFEITED");
});

test("normalizeSessionReplay unwraps calledNumbers and winnerResults with isMine + cellIndexes", () => {
  const replay = normalizeSessionReplay(
    {
      calledNumbers: [
        { letter: "B", number: 7, order: 1 },
        { letter: "O", number: 71, order: 2 },
      ],
    },
    {
      winnerResults: [
        {
          gameCartelaId: "gc-w1",
          cartelaId: "c-10",
          cartelaNumber: 42,
          isMine: true,
          amount: "500.00",
          winningBallCellIndex: 4,
          lastCalledNumber: 71,
          completedPatterns: [{ key: "ONE_LINE", name: "One Line", cellIndexes: [0, 1, 2, 3, 4] }],
        },
      ],
    },
  );

  assert.equal(replay.calledNumbers.length, 2);
  assert.equal(replay.calledNumbers[1].number, 71);
  assert.equal(replay.winnerResults.length, 1);
  assert.equal(replay.winnerResults[0].isMine, true);
  assert.equal(replay.winnerResults[0].winningBallCellIndex, 4);
  assert.deepEqual(replay.winnerResults[0].completedPatterns?.[0].cellIndexes, [0, 1, 2, 3, 4]);
});

test("toPaginated normalizes backend pagination.totalItems into total", () => {
  const res = toPaginated(
    {
      items: [{ id: "1" }],
      pagination: { page: 2, pageSize: 20, totalItems: 45, totalPages: 3 },
    } as never,
    2,
    20,
  );
  assert.equal(res.pagination.total, 45);
  assert.equal(res.pagination.totalPages, 3);
});

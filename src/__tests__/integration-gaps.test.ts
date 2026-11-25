import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolveBigGamePresentationSeed,
  resolveRetainedBigGameCardAfterCurrentNull,
} from "../features/games/domain/big-game-phase";
import {
  isBigGameSummaryDismissed,
  markBigGameSummaryDismissed,
  type StorageLike,
} from "../features/games/domain/big-game-summary-ledger";
import { mapDisplayConfig } from "../features/games/games.mappers";
import { touchesBigGame } from "../features/games/hooks/use-big-game-socket-sync";
import type { BigGameCurrentState, GameSession } from "../features/games/games.types";
import { normalizeReplayCalledBalls } from "../features/history/history.api";

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

function makeBigGameSession(overrides: Partial<GameSession> = {}): GameSession {
  return {
    id: "sess-1",
    slotId: "slot-bg",
    playCode: "BG-1",
    status: "READY",
    category: "BIG_GAME",
    isBigGame: true,
    entryFee: 50,
    prizePool: 5000,
    roundIndex: 1,
    roundCount: 3,
    ...overrides,
  };
}

describe("Verified Integration Fixes & Big Game Lifecycle", () => {
  it("mapDisplayConfig honors backend bigGamePromotionCardEnabled flag", () => {
    assert.equal(mapDisplayConfig({ bigGamePromotionCardEnabled: false }).bigGameAnnouncementEnabled, false);
    assert.equal(mapDisplayConfig({ bigGamePromotionCardEnabled: true }).bigGameAnnouncementEnabled, true);
    assert.equal(mapDisplayConfig({}).bigGameAnnouncementEnabled, true);
  });

  it("resolveBigGamePresentationSeed pins Round N when Round N+1 READY arrives until dismissed", () => {
    const state: BigGameCurrentState = {
      session: makeBigGameSession({
        id: "sess-r2",
        roundIndex: 2,
        roundCount: 3,
        status: "READY",
        scheduledStartAt: "2026-11-25T11:00:00.000Z",
      }),
      nextRoundRegistration: null,
      bigGameName: "Evening Jackpot",
      bigGameTicketBalance: 2,
      bigGameTicketSlotId: "slot-bg",
      heldWaitingForLiveSlot: false,
      blockingLiveGame: null,
      previousRound: {
        roundIndex: 1,
        sessionId: "sess-r1",
        status: "FINISHED",
        prizeAmount: 5000,
        winners: [],
      },
      finishedRounds: [],
    };

    const seeded = resolveBigGamePresentationSeed(state, { isPreviousSummaryDismissed: false });
    assert.ok(seeded);
    assert.equal(seeded.session.id, "sess-r1");
    assert.equal(seeded.session.status, "FINISHED");
    assert.equal(seeded.session.roundIndex, 1);
    assert.equal(seeded.nextRoundRegistration?.id, "sess-r2");

    const afterDismiss = resolveBigGamePresentationSeed(state, { isPreviousSummaryDismissed: true });
    assert.ok(afterDismiss);
    assert.equal(afterDismiss.session.id, "sess-r2");
    assert.equal(afterDismiss.session.status, "READY");
  });

  it("resolveRetainedBigGameCardAfterCurrentNull retains final round until dismissed", () => {
    const storage = createMemoryStorage();
    const finalLive: BigGameCurrentState = {
      session: makeBigGameSession({
        id: "sess-r3",
        roundIndex: 3,
        roundCount: 3,
        status: "PLAYING",
      }),
      nextRoundRegistration: null,
      bigGameName: "Finale",
      bigGameTicketBalance: 0,
      bigGameTicketSlotId: null,
      heldWaitingForLiveSlot: false,
      blockingLiveGame: null,
      previousRound: null,
      finishedRounds: [],
    };

    const retained = resolveRetainedBigGameCardAfterCurrentNull({
      previousState: finalLive,
      alreadyRetained: null,
      isDismissed: ({ slotId, sessionId }) =>
        isBigGameSummaryDismissed({ userId: "user-1", slotId, sessionId }, storage),
      nowIso: "2026-11-25T12:00:00.000Z",
    });
    assert.ok(retained);
    assert.equal(retained.session.id, "sess-r3");
    assert.equal(retained.session.status, "FINISHED");

    markBigGameSummaryDismissed({ userId: "user-1", slotId: "slot-bg", sessionId: "sess-r3" }, storage);
    const afterDismiss = resolveRetainedBigGameCardAfterCurrentNull({
      previousState: finalLive,
      alreadyRetained: retained,
      isDismissed: ({ slotId, sessionId }) =>
        isBigGameSummaryDismissed({ userId: "user-1", slotId, sessionId }, storage),
    });
    assert.equal(afterDismiss, null);
  });

  it("touchesBigGame matches by category, isBigGame, sessionId, and slotId", () => {
    const tracked = {
      sessionIds: new Set(["sess-bg-1", "sess-bg-2"]),
      slotIds: new Set(["slot-bg"]),
    };
    assert.equal(touchesBigGame({ category: "BIG_GAME" }, tracked), true);
    assert.equal(touchesBigGame({ isBigGame: true }, tracked), true);
    assert.equal(touchesBigGame({ sessionId: "sess-bg-2" }, tracked), true);
    assert.equal(touchesBigGame({ gameSlotId: "slot-bg" }, tracked), true);
    assert.equal(touchesBigGame({ category: "NORMAL", sessionId: "sess-normal" }, tracked), false);
  });

  it("normalizeReplayCalledBalls maps backend `order` cleanly and sorts ascending", () => {
    const balls = normalizeReplayCalledBalls({
      totalCount: 2,
      calledNumbers: [
        { letter: "O", number: 66, order: 2 },
        { letter: "B", number: 7, order: 1 },
      ],
    });
    assert.deepEqual(
      balls.map((b) => ({ letter: b.letter, number: b.number, callOrder: b.callOrder })),
      [
        { letter: "B", number: 7, callOrder: 1 },
        { letter: "O", number: 66, callOrder: 2 },
      ],
    );
  });
});

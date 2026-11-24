import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatBigGameCountdown,
  isBigGameRegistrationWindowOpen,
  resolveBigGamePhase,
} from "../features/games/domain/big-game-phase";

describe("Big Game Phase Machine", () => {
  const baseSession = {
    status: "READY" as const,
    category: "BIG_GAME" as const,
    isBigGame: true,
    registrationOpen: false,
    registrationOpensAt: "2026-11-24T10:00:00.000Z",
    scheduledStartAt: "2026-11-24T10:30:00.000Z",
  };

  it("resolves 'none' for null or undefined session", () => {
    assert.equal(resolveBigGamePhase(null, Date.now()), "none");
    assert.equal(resolveBigGamePhase(undefined, Date.now()), "none");
  });

  it("resolves terminal statuses directly", () => {
    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "CANCELLED" },
        Date.parse("2026-11-24T10:15:00.000Z"),
      ),
      "cancelled",
    );

    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "FINISHED" },
        Date.parse("2026-11-24T10:45:00.000Z"),
      ),
      "finishedReview",
    );

    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "NO_WINNER" },
        Date.parse("2026-11-24T10:45:00.000Z"),
      ),
      "finishedReview",
    );
  });

  it("resolves live statuses directly", () => {
    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "PLAYING" },
        Date.parse("2026-11-24T10:35:00.000Z"),
      ),
      "live",
    );

    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "CHECKING" },
        Date.parse("2026-11-24T10:35:00.000Z"),
      ),
      "live",
    );

    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, status: "WINNER_WINDOW" },
        Date.parse("2026-11-24T10:35:00.000Z"),
      ),
      "live",
    );
  });

  it("resolves 'beforeRegistrationOpens' when now < registrationOpensAt", () => {
    const beforeReg = Date.parse("2026-11-24T09:45:00.000Z");
    assert.equal(resolveBigGamePhase(baseSession, beforeReg), "beforeRegistrationOpens");
    assert.equal(isBigGameRegistrationWindowOpen(baseSession, beforeReg), false);
  });

  it("resolves 'registrationOpen' when registration opens and start is in future", () => {
    const duringReg = Date.parse("2026-11-24T10:15:00.000Z");
    assert.equal(resolveBigGamePhase(baseSession, duringReg), "registrationOpen");
    assert.equal(isBigGameRegistrationWindowOpen(baseSession, duringReg), true);
  });

  it("resolves 'waitingToPlay' when start time is reached or passed while still READY", () => {
    const atStart = Date.parse("2026-11-24T10:30:00.000Z");
    const afterStart = Date.parse("2026-11-24T10:35:00.000Z");
    assert.equal(resolveBigGamePhase(baseSession, atStart), "waitingToPlay");
    assert.equal(resolveBigGamePhase(baseSession, afterStart), "waitingToPlay");
  });

  it("resolves 'waitingToPlay' when heldWaitingForLiveSlot is true", () => {
    const duringReg = Date.parse("2026-11-24T10:15:00.000Z");
    assert.equal(
      resolveBigGamePhase(
        { ...baseSession, heldWaitingForLiveSlot: true },
        duringReg,
      ),
      "waitingToPlay",
    );
  });

  describe("formatBigGameCountdown", () => {
    const now = Date.parse("2026-11-24T10:00:00.000Z");

    it("returns '0 sec' for past or null target", () => {
      assert.equal(formatBigGameCountdown(null, now), "0 sec");
      assert.equal(formatBigGameCountdown("2026-11-24T09:59:00.000Z", now), "0 sec");
    });

    it("formats seconds", () => {
      assert.equal(formatBigGameCountdown("2026-11-24T10:00:45.000Z", now), "45 sec");
      assert.equal(
        formatBigGameCountdown("2026-11-24T10:00:45.000Z", now, { compact: true }),
        "0:45",
      );
    });

    it("formats minutes and seconds", () => {
      assert.equal(formatBigGameCountdown("2026-11-24T10:05:30.000Z", now), "5 min 30 sec");
      assert.equal(
        formatBigGameCountdown("2026-11-24T10:05:30.000Z", now, { compact: true }),
        "5:30",
      );
    });

    it("formats hours and minutes", () => {
      assert.equal(formatBigGameCountdown("2026-11-24T12:15:00.000Z", now), "2 hr 15 min");
    });
  });
});

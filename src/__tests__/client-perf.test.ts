import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import { flushInvalidations, scheduleInvalidation } from "../features/games/invalidation-batcher";
import { applyCartelaCountToBigGame } from "../features/games/hooks/use-big-game-socket-sync";
import { isPageVisible } from "../features/games/hooks/use-arena-socket-sync";
import { gameKeys } from "../features/games/games.queries";
import { liveStaleTime } from "../lib/tanstack-query/live-stale-time";
import { resyncDelayMs } from "../features/realtime/reconnect-resync";
import type { BigGameCurrentState, GameSession } from "../features/games/games.types";

function trackingClient() {
  const client = new QueryClient();
  const invalidated: string[] = [];
  client.invalidateQueries = (async (filters?: { queryKey?: readonly unknown[] }) => {
    invalidated.push(JSON.stringify(filters?.queryKey));
  }) as QueryClient["invalidateQueries"];
  return { client, invalidated };
}

describe("invalidation batcher", () => {
  it("turns a socket burst from three hooks into one invalidation per key", () => {
    const { client, invalidated } = trackingClient();
    const burst = [gameKeys.operations(), gameKeys.bigGame(), gameKeys.session("s1"), ["wallet"]];
    // Arena, GamesRealtimeSync and the big-game sync all react to the same round end.
    for (let hook = 0; hook < 3; hook++) scheduleInvalidation(client, burst);
    scheduleInvalidation(client, [gameKeys.operations()]);
    assert.equal(invalidated.length, 0, "nothing runs before the window closes");
    flushInvalidations(client);
    assert.equal(invalidated.length, 4);
    assert.equal(new Set(invalidated).size, 4);
  });

  it("drops keys already covered by a broader scheduled key", () => {
    const { client, invalidated } = trackingClient();
    scheduleInvalidation(client, [["wallet", "balance"], ["wallet"]]);
    flushInvalidations(client);
    assert.deepEqual(invalidated, [JSON.stringify(["wallet"])]);
  });

  it("flushes immediately when asked (cancellations)", () => {
    const { client, invalidated } = trackingClient();
    scheduleInvalidation(client, [gameKeys.operations()]);
    scheduleInvalidation(client, [gameKeys.bigGame()], { immediate: true });
    assert.equal(invalidated.length, 2);
  });

  it("keeps separate query clients apart", () => {
    const a = trackingClient();
    const b = trackingClient();
    scheduleInvalidation(a.client, [["x"]]);
    flushInvalidations(b.client);
    assert.equal(b.invalidated.length, 0);
    flushInvalidations(a.client);
    assert.equal(a.invalidated.length, 1);
  });
});

describe("big game cartela counts", () => {
  it("patches count and prize in place without a refetch", () => {
    const client = new QueryClient();
    const session = { id: "bg1", registeredCartelasCount: 10, registeredCount: 10, prizeAmount: 100, prizePool: 100 } as GameSession;
    client.setQueryData<BigGameCurrentState>(gameKeys.bigGame(), {
      session,
      nextRoundRegistration: null,
    } as unknown as BigGameCurrentState);
    let refetches = 0;
    client.invalidateQueries = (async () => {
      refetches += 1;
    }) as QueryClient["invalidateQueries"];

    applyCartelaCountToBigGame(client, { sessionId: "bg1", registeredCartelasCount: 11, prizeAmount: 110 });

    const next = client.getQueryData<BigGameCurrentState>(gameKeys.bigGame())!;
    assert.equal(next.session.registeredCartelasCount, 11);
    assert.equal(next.session.prizeAmount, 110);
    assert.equal(refetches, 0);
  });

  it("leaves the cache untouched for another session", () => {
    const client = new QueryClient();
    const state = { session: { id: "bg1", registeredCartelasCount: 10 }, nextRoundRegistration: null } as unknown as BigGameCurrentState;
    client.setQueryData(gameKeys.bigGame(), state);
    applyCartelaCountToBigGame(client, { sessionId: "other", registeredCartelasCount: 99, prizeAmount: null });
    assert.equal(client.getQueryData(gameKeys.bigGame()), state);
  });
});

describe("socket-aware freshness", () => {
  const g = globalThis as unknown as { document?: unknown };
  afterEach(() => {
    delete g.document;
  });

  it("never refetches socket-backed data on navigation while connected", () => {
    assert.equal(liveStaleTime(true, 2000), Infinity);
    assert.equal(liveStaleTime(false, 2000), 2000);
  });

  it("skips polling while the webview is hidden", () => {
    g.document = { visibilityState: "hidden" };
    assert.equal(isPageVisible(), false);
    g.document = { visibilityState: "visible" };
    assert.equal(isPageVisible(), true);
  });
});

describe("reconnect resync jitter", () => {
  it("spreads the post-deploy resync over 0.3-1.8s instead of firing together", () => {
    assert.equal(resyncDelayMs(() => 0), 300);
    assert.equal(resyncDelayMs(() => 0.999), 1798);
  });
});

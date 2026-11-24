import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveActiveBottomTab } from "../components/shared/bottom-nav";

describe("BottomNav 4-tab active route resolution", () => {
  it("resolves Play vs Big Game without overlap", () => {
    assert.equal(resolveActiveBottomTab("/"), "play");
    assert.equal(resolveActiveBottomTab("/play"), "play");
    assert.equal(resolveActiveBottomTab("/play/session-123"), "play");
    assert.equal(resolveActiveBottomTab("/play/big-game"), "bigGame");
  });

  it("resolves Wallet and combined Profile + Settings subroutes", () => {
    assert.equal(resolveActiveBottomTab("/wallet"), "wallet");
    assert.equal(resolveActiveBottomTab("/wallet/deposit"), "wallet");
    assert.equal(resolveActiveBottomTab("/settings"), "settings");
    assert.equal(resolveActiveBottomTab("/settings/sound"), "settings");
    assert.equal(resolveActiveBottomTab("/profile"), "settings");
    assert.equal(resolveActiveBottomTab("/profile/sessions"), "settings");
    assert.equal(resolveActiveBottomTab("/history"), "settings");
    assert.equal(resolveActiveBottomTab("/leaderboard"), "settings");
    assert.equal(resolveActiveBottomTab("/cartelas"), "settings");
  });
});

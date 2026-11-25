import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SESSION_EXPIRY_COOLDOWN_MS,
  SessionExpiryCoordinator,
} from "../features/auth/session-expiry-guard";
import {
  getAuthErrorMessage,
  getWelcomeBonusDeniedMessage,
} from "../features/auth/auth-errors";
import { isPublicOptionalAuthGetPath } from "../lib/auth/bff-public-paths";
import {
  IS_HTTPS_SESSION,
  PLAIN_SESSION_COOKIE_NAME,
  SECURE_SESSION_COOKIE_NAME,
  isHttpsSessionRequest,
  resolveSessionCookieName,
  resolveSessionCookieOptions,
} from "../lib/auth/session-cookie";

describe("Authentication Flow & BFF Guards", () => {
  it("SessionExpiryCoordinator ignores 401s for guests and deduplicates bursts", () => {
    const coordinator = new SessionExpiryCoordinator(5_000);

    // Guests never trigger session-expired toast/modal loops
    assert.equal(coordinator.tryBegin(false, 1_000), false);

    // First active-session 401 begins handling
    assert.equal(coordinator.tryBegin(true, 1_000), true);

    // Concurrent 401 while still handling is dropped
    assert.equal(coordinator.tryBegin(true, 1_050), false);

    // Even right after async signOut finishes, cooldown blocks duplicate 401 toasts
    coordinator.finish();
    assert.equal(coordinator.tryBegin(true, 2_000), false);

    // After cooldown expires, a real subsequent expiry can fire again
    assert.equal(
      coordinator.tryBegin(true, 1_000 + SESSION_EXPIRY_COOLDOWN_MS + 1),
      true,
    );
    coordinator.finish();

    // Fresh interactive sign-in clears the cooldown immediately
    coordinator.reset();
    assert.equal(coordinator.tryBegin(true, 1_000 + SESSION_EXPIRY_COOLDOWN_MS + 10), true);
  });

  it("isPublicOptionalAuthGetPath allows public GETs anonymously while keeping private routes protected", () => {
    assert.equal(isPublicOptionalAuthGetPath("games/operations/current"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/display-config"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/leaderboard/cartela-wins"), true);
    assert.equal(isPublicOptionalAuthGetPath("cartelas"), true);
    assert.equal(
      isPublicOptionalAuthGetPath("games/sessions/sess-1/registration-state"),
      true,
    );
    assert.equal(
      isPublicOptionalAuthGetPath("games/sessions/sess-1/called-numbers"),
      true,
    );
    assert.equal(
      isPublicOptionalAuthGetPath("games/slots/slot-1/big-game/round-winners"),
      true,
    );

    assert.equal(isPublicOptionalAuthGetPath("users/me"), false);
    assert.equal(isPublicOptionalAuthGetPath("wallet/me"), false);
    assert.equal(isPublicOptionalAuthGetPath("games/big-game/current"), false);
    assert.equal(isPublicOptionalAuthGetPath("cartelas/c-1/board"), false);
    assert.equal(isPublicOptionalAuthGetPath("auth/sessions"), false);
  });

  it("isHttpsSessionRequest detects forwarded HTTPS and tunnel hosts regardless of env default", () => {
    const httpReq = {
      headers: new Headers({ host: "localhost:3000" }),
      nextUrl: { protocol: "http:" },
    };
    assert.equal(isHttpsSessionRequest(httpReq), IS_HTTPS_SESSION);

    const forwardedHttpsReq = {
      headers: new Headers({
        host: "localhost:3000",
        "x-forwarded-proto": "https, http",
      }),
      nextUrl: { protocol: "http:" },
    };
    assert.equal(isHttpsSessionRequest(forwardedHttpsReq), true);

    const tunnelReq = {
      headers: new Headers({ host: "demo-tunnel.trycloudflare.com" }),
      nextUrl: { protocol: "http:" },
    };
    assert.equal(isHttpsSessionRequest(tunnelReq), true);

    assert.equal(resolveSessionCookieName(true), SECURE_SESSION_COOKIE_NAME);
    assert.equal(resolveSessionCookieName(false), PLAIN_SESSION_COOKIE_NAME);
    assert.deepEqual(resolveSessionCookieOptions(true), {
      httpOnly: true,
      sameSite: "none",
      path: "/",
      secure: true,
    });
    assert.deepEqual(resolveSessionCookieOptions(false), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: false,
    });
  });

  it("getAuthErrorMessage and getWelcomeBonusDeniedMessage unwrap nested API errors cleanly", () => {
    assert.equal(
      getAuthErrorMessage(new Error("Invalid OTP"), "Fallback"),
      "Invalid OTP",
    );
    assert.equal(
      getAuthErrorMessage(
        { response: { data: { error: { message: "Ticket expired" } } } },
        "Fallback",
      ),
      "Ticket expired",
    );
    assert.equal(
      getAuthErrorMessage(
        { response: { data: { message: "Phone already registered" } } },
        "Fallback",
      ),
      "Phone already registered",
    );
    assert.equal(getAuthErrorMessage({}, "Fallback"), "Fallback");

    assert.equal(
      getWelcomeBonusDeniedMessage("USER_ALREADY_CLAIMED"),
      "Welcome bonus was already claimed on this phone number.",
    );
    assert.equal(
      getWelcomeBonusDeniedMessage("DEVICE_ALREADY_CLAIMED"),
      "Welcome bonus was already claimed on this device.",
    );
    assert.equal(getWelcomeBonusDeniedMessage(null), null);
  });
});

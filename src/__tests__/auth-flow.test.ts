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
import {
  extractBackendErrorMessage,
  refreshBackendSession,
} from "../lib/auth/backend-fetch";
import { isPublicOptionalAuthGetPath } from "../lib/auth/bff-public-paths";
import {
  IS_HTTPS_SESSION,
  PLAIN_SESSION_COOKIE_NAME,
  SECURE_SESSION_COOKIE_NAME,
  getExpiredSessionCookieHeaders,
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
    assert.equal(isPublicOptionalAuthGetPath("games"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/operations/current"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/display-config"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/support-config"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/registration-cashback-config"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/leaderboard/cartela-wins"), true);
    assert.equal(isPublicOptionalAuthGetPath("games/slots/slot-1"), true);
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
      isPublicOptionalAuthGetPath("games/sessions/sess-1/winner-result"),
      true,
    );
    assert.equal(
      isPublicOptionalAuthGetPath("games/sessions/sess-1/winner-results"),
      true,
    );
    assert.equal(
      isPublicOptionalAuthGetPath("games/slots/slot-1/big-game/round-winners"),
      true,
    );

    assert.equal(isPublicOptionalAuthGetPath("games/history"), false);
    assert.equal(isPublicOptionalAuthGetPath("users/me"), false);
    assert.equal(isPublicOptionalAuthGetPath("wallet/me"), false);
    assert.equal(isPublicOptionalAuthGetPath("games/big-game/current"), false);
    assert.equal(isPublicOptionalAuthGetPath("cartelas/c-1/board"), false);
    assert.equal(isPublicOptionalAuthGetPath("auth/sessions"), false);
  });

  it("getExpiredSessionCookieHeaders expires both HTTP and HTTPS session cookie names", () => {
    const expired = getExpiredSessionCookieHeaders(true);
    assert.deepEqual(
      expired.map((item) => item.name).sort(),
      [PLAIN_SESSION_COOKIE_NAME, SECURE_SESSION_COOKIE_NAME].sort(),
    );
    for (const item of expired) {
      assert.equal(item.value, "");
      assert.equal(item.options.maxAge, 0);
    }
  });

  it("extractBackendErrorMessage unwraps nested NestJS error envelopes", () => {
    assert.equal(
      extractBackendErrorMessage({
        success: false,
        error: { message: "Current password is incorrect", code: "UNAUTHORIZED" },
      }),
      "Current password is incorrect",
    );
    assert.equal(
      extractBackendErrorMessage({
        error: { reason: "USER_BLOCKED" },
      }),
      "USER_BLOCKED",
    );
    assert.equal(
      extractBackendErrorMessage({ message: ["Phone must be 2519..."] }),
      "Phone must be 2519...",
    );
  });

  it("refreshBackendSession caches rotated tokens briefly so sequential calls do not replay a spent token", async () => {
    const originalFetch = globalThis.fetch;
    let fetchCalls = 0;

    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "new-access-jwt",
            refreshToken: "new-refresh-jwt",
            user: { id: "u-1", fullName: "Tester" },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    try {
      const tokenKey = `spent-rt-${Date.now()}`;
      const first = await refreshBackendSession(tokenKey, "dev-1");
      const second = await refreshBackendSession(tokenKey, "dev-1");
      assert.equal(fetchCalls, 1);
      assert.equal(first?.accessToken, "new-access-jwt");
      assert.equal(second?.refreshToken, "new-refresh-jwt");
    } finally {
      globalThis.fetch = originalFetch;
    }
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

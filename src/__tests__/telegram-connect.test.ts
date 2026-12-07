import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AUTH_ERROR,
  AuthFlowError,
  decodeAuthError,
  encodeAuthError,
  isTicketExpiredMessage,
} from "../lib/auth/auth-errors";
import { authPreferences } from "../lib/auth/auth-preferences";
import { extractBackendErrorCode } from "../lib/auth/backend-fetch";

test("needs-phone and needs-password outcomes carry the ticket and expiry through NextAuth's error string", () => {
  const encoded = encodeAuthError(AUTH_ERROR.NEEDS_PHONE, "tk|x", "2026-01-01T00:15:00.000Z");
  const decoded = decodeAuthError(encoded);
  assert.equal(decoded.code, AUTH_ERROR.NEEDS_PHONE);
  // A separator inside an argument can't shift the fields.
  assert.deepEqual(decoded.args, ["tk x", "2026-01-01T00:15:00.000Z"]);

  const encodedPassword = encodeAuthError(
    AUTH_ERROR.NEEDS_PASSWORD,
    "tk-pw",
    "2026-01-01T00:20:00.000Z",
  );
  const decodedPassword = decodeAuthError(encodedPassword);
  assert.equal(decodedPassword.code, AUTH_ERROR.NEEDS_PASSWORD);
  assert.deepEqual(decodedPassword.args, ["tk-pw", "2026-01-01T00:20:00.000Z"]);
});

test("unknown errors decode to a plain message; coded ones keep their message", () => {
  assert.deepEqual(decodeAuthError("Invalid phone number or password"), {
    code: null,
    args: [],
    message: "Invalid phone number or password",
  });
  const unsupported = new AuthFlowError(
    decodeAuthError(encodeAuthError(AUTH_ERROR.PHONE_NOT_SUPPORTED, "Only Ethio Telecom numbers")),
    "fallback",
  );
  assert.equal(unsupported.code, AUTH_ERROR.PHONE_NOT_SUPPORTED);
  assert.equal(unsupported.message, "Only Ethio Telecom numbers");
  const routeUnavailable = new AuthFlowError(
    decodeAuthError(encodeAuthError(AUTH_ERROR.ROUTE_UNAVAILABLE, "Cannot POST /auth/telegram/complete-contact")),
    "fallback",
  );
  assert.equal(routeUnavailable.code, AUTH_ERROR.ROUTE_UNAVAILABLE);
  assert.equal(new AuthFlowError(decodeAuthError(AUTH_ERROR.CONTACT_PENDING), "fallback").message, "fallback");
});

test("backend error codes are read from the top level or the nested error", () => {
  assert.equal(extractBackendErrorCode({ code: "USER_BLOCKED", message: "blocked" }), "USER_BLOCKED");
  assert.equal(extractBackendErrorCode({ error: { code: "PHONE_NOT_SUPPORTED" } }), "PHONE_NOT_SUPPORTED");
  assert.equal(extractBackendErrorCode({ message: { code: "USER_BLOCKED" } }), "USER_BLOCKED");
  assert.equal(extractBackendErrorCode({ message: "plain" }), null);
});

test("expired or used tickets are recognised from backend messages", () => {
  assert.ok(isTicketExpiredMessage("Telegram session expired. Try again."));
  assert.ok(isTicketExpiredMessage("This Telegram session was already used. Try again."));
  assert.ok(!isTicketExpiredMessage("Share the phone number of your own Telegram account"));
});

test("an explicit logout only blocks silent sign-in for the Telegram account that logged out", () => {
  const store = new Map<string, string>();
  const g = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g;
  g.window = {};
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  try {
    authPreferences.setSignedOut(true, 42);
    assert.equal(authPreferences.isSignedOut(42), true);
    assert.equal(authPreferences.isSignedOut(7), false, "another Telegram user still signs in silently");
    authPreferences.setSignedOut(false);
    assert.equal(authPreferences.isSignedOut(42), false);
    authPreferences.setSignedOut(true);
    assert.equal(authPreferences.isSignedOut(7), true, "logout outside Telegram applies to everyone");
  } finally {
    if (!hadWindow) delete g.window;
    delete g.localStorage;
  }
});

test("identity UI never falls back to unverified Telegram data (initDataUnsafe)", () => {
  const root = join(process.cwd(), "src");
  for (const file of [
    "components/shared/header.tsx",
    "features/settings/components/settings-profile-section.tsx",
    "features/profile/components/telegram-link-card.tsx",
  ]) {
    const source = readFileSync(join(root, file), "utf8");
    assert.ok(!/tgUser|useTma\(|initDataUnsafe/.test(source), `${file} must use the signed-in account only`);
  }
});

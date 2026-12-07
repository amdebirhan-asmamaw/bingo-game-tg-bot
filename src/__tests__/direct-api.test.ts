import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isBusiness401,
  isSessionAuthPath,
  resolveApiBase,
  unwrapSuccess,
} from "../lib/http/api-routing";
import { accessToken } from "../lib/auth/access-token";
import { apiClient, ApiError, registerSessionExpiredHandler } from "../lib/http/api-client";

const API = "https://api.example.com";
const ORIGIN = "https://app.example.com";

describe("API routing rules", () => {
  it("always calls the backend directly at NEXT_PUBLIC_API_URL", () => {
    assert.equal(resolveApiBase(`${API}/`), API);
    assert.equal(resolveApiBase("http://localhost:4000"), "http://localhost:4000");
    assert.equal(resolveApiBase(undefined), "http://localhost:4000");
  });

  it("sends only the refresh-token session endpoints through the session route", () => {
    for (const path of ["/auth/sessions", "auth/change-password", "/auth/set-password", "/auth/sessions/logout-others"]) {
      assert.equal(isSessionAuthPath(path), true, path);
    }
    for (const path of ["/wallet/me", "/auth/me", "/games/operations/current", "/withdrawals", "/deposits"]) {
      assert.equal(isSessionAuthPath(path), false, path);
    }
  });

  it("treats a specific 401 on withdrawals as a business error, a generic one as expiry", () => {
    assert.equal(isBusiness401("POST", "/withdrawals", { success: false, error: { message: "Invalid PIN" } }), true);
    assert.equal(isBusiness401("POST", "/withdrawals", { message: "Unauthorized" }), false);
    assert.equal(isBusiness401("GET", "/withdrawals", { message: "Invalid PIN" }), false);
    assert.equal(isBusiness401("POST", "/wallet/me", { message: "Invalid PIN" }), false);
  });

  it("unwraps the success envelope the way the BFF did", () => {
    assert.deepEqual(unwrapSuccess({ success: true, data: { id: 1 } }, false), { id: 1 });
    assert.deepEqual(
      unwrapSuccess({ success: true, data: [1, 2], meta: { pagination: { page: 1 } } }, true),
      { items: [1, 2], pagination: { page: 1 } },
    );
    assert.deepEqual(unwrapSuccess({ success: true, data: [1, 2], meta: { pagination: { page: 1 } } }, false), [1, 2]);
    assert.deepEqual(unwrapSuccess({ plain: true }, false), { plain: true });
  });
});

type Call = { url: string; init: RequestInit };

describe("direct API requests", () => {
  const calls: Call[] = [];
  let handler: (url: string, init: RequestInit) => Response;
  let expired = 0;
  const originalFetch = globalThis.fetch;
  const g = globalThis as unknown as { window?: unknown };

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const authOf = (call: Call) => new Headers(call.init.headers).get("authorization");
  const backendCalls = () => calls.filter((c) => c.url.startsWith(API));

  beforeEach(() => {
    calls.length = 0;
    expired = 0;
    process.env.NEXT_PUBLIC_API_URL = API;
    g.window = { location: { origin: ORIGIN } };
    accessToken.clear();
    registerSessionExpiredHandler(() => {
      expired += 1;
    });
    globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = String(input);
      calls.push({ url, init });
      return handler(url, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    delete g.window;
    registerSessionExpiredHandler(null);
    accessToken.clear();
  });

  it("calls the backend directly with the token and unwraps the envelope", async () => {
    handler = (url) =>
      url.includes("/api/auth/socket-token") ? json(200, { token: "tok-1" }) : json(200, { success: true, data: { balance: "10" } });
    const { data } = await apiClient.get<{ balance: string }>("/wallet/me");
    assert.deepEqual(data, { balance: "10" });
    const [call] = backendCalls();
    assert.equal(call.url, `${API}/wallet/me`);
    assert.equal(authOf(call), "Bearer tok-1");
    assert.equal(call.init.credentials, undefined);
    // One token fetch serves later calls too.
    await apiClient.get("/wallet/me");
    assert.equal(calls.filter((c) => c.url.includes("socket-token")).length, 1);
  });

  it("returns { items, pagination } for paginated lists", async () => {
    handler = (url) =>
      url.includes("socket-token")
        ? json(200, { token: "tok" })
        : json(200, { success: true, data: [{ id: "d1" }], meta: { pagination: { page: 1, total: 1 } } });
    const { data } = await apiClient.get("/deposits/me", { params: { page: 1 }, paginated: true });
    assert.deepEqual(data, { items: [{ id: "d1" }], pagination: { page: 1, total: 1 } });
    assert.equal(backendCalls()[0].url, `${API}/deposits/me?page=1`);
  });

  it("refreshes the token once on 401 and retries", async () => {
    handler = (url, init) => {
      if (url.includes("socket-token")) return json(200, { token: url.includes("refresh=1") ? "fresh" : "stale" });
      return new Headers(init.headers).get("authorization") === "Bearer fresh"
        ? json(200, { success: true, data: { ok: true } })
        : json(401, { message: "Unauthorized" });
    };
    const { data } = await apiClient.get("/wallet/me");
    assert.deepEqual(data, { ok: true });
    assert.deepEqual(backendCalls().map(authOf), ["Bearer stale", "Bearer fresh"]);
    assert.equal(expired, 0);
  });

  it("reports an expired session when the refresh yields no token", async () => {
    handler = (url) => (url.includes("socket-token") ? json(200, { token: url.includes("refresh=1") ? "" : "stale" }) : json(401, { message: "Unauthorized" }));
    await assert.rejects(apiClient.get("/wallet/me"), (err: unknown) => err instanceof ApiError && err.status === 401);
    assert.equal(expired, 1);
  });

  it("keeps the session on a business 401 (withdrawal PIN)", async () => {
    handler = (url) =>
      url.includes("socket-token") ? json(200, { token: "tok" }) : json(401, { success: false, error: { message: "Invalid PIN" } });
    await assert.rejects(apiClient.post("/withdrawals", { amount: 10 }), /Invalid PIN/);
    assert.equal(expired, 0);
    assert.equal(calls.filter((c) => c.url.includes("refresh=1")).length, 0);
  });

  it("falls back to an anonymous call for public reads when signed out", async () => {
    handler = (url, init) => {
      if (url.includes("socket-token")) return json(200, { token: url.includes("refresh=1") ? "" : "expired" });
      return new Headers(init.headers).get("authorization")
        ? json(401, { message: "Unauthorized" })
        : json(200, { success: true, data: { sessions: [] } });
    };
    const { data } = await apiClient.get("/games/operations/current");
    assert.deepEqual(data, { sessions: [] });
    assert.equal(authOf(backendCalls().at(-1)!), null);
    assert.equal(expired, 0);
  });

  it("asks for a token once for a signed-out visitor, not before every call", async () => {
    handler = (url) => (url.includes("socket-token") ? json(200, { token: "" }) : json(200, { success: true, data: [] }));
    await apiClient.get("/games/operations/current");
    await apiClient.get("/games/time-config");
    await apiClient.get("/cartelas");
    assert.equal(calls.filter((c) => c.url.includes("socket-token")).length, 1);
    assert.equal(backendCalls().every((c) => authOf(c) === null), true);
  });

  it("sends refresh-token endpoints through the session route with the cookie", async () => {
    handler = () => json(200, { ok: true });
    await apiClient.post("/auth/change-password", { currentPassword: "a", newPassword: "b" });
    assert.equal(calls[0].url, `${ORIGIN}/api/bff/auth/change-password`);
    assert.equal(calls[0].init.credentials, "include");
  });
});

describe("session route is not a general proxy", () => {
  it("answers 404 for any non-session path or wrong method, without calling the backend", async () => {
    const { GET, POST } = await import("../app/api/bff/[...path]/route");
    const { NextRequest } = await import("next/server");
    const call = (handler: typeof GET, method: string, path: string[]) =>
      handler(new NextRequest(`https://app.example.com/api/bff/${path.join("/")}`, { method }), {
        params: Promise.resolve({ path }),
      });
    assert.equal((await call(GET, "GET", ["wallet", "me"])).status, 404);
    assert.equal((await call(POST, "POST", ["deposits"])).status, 404);
    assert.equal((await call(POST, "POST", ["auth", "sessions"])).status, 404);
  });
});

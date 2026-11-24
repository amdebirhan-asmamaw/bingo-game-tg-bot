import test from "node:test";
import assert from "node:assert/strict";
import { decodeJwtExpiryMs, SocketTokenCache, TOKEN_MIN_REMAINING_MS } from "../lib/socket/socket-token-cache";

function jwtWithExp(expSeconds: number): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256" })}.${b64({ sub: "u1", exp: expSeconds })}.sig`;
}

test("decodeJwtExpiryMs reads exp and rejects garbage", () => {
  assert.equal(decodeJwtExpiryMs(jwtWithExp(1_000)), 1_000_000);
  assert.equal(decodeJwtExpiryMs("not-a-jwt"), null);
  assert.equal(decodeJwtExpiryMs(""), null);
});

test("cache serves a fresh token without refetching", async () => {
  let now = 0;
  let calls = 0;
  const token = jwtWithExp(600); // expires at 600s
  const cache = new SocketTokenCache(async () => {
    calls += 1;
    return token;
  }, () => now);

  assert.equal(cache.peek(), "");
  assert.equal(await cache.get(), token);
  assert.equal(cache.peek(), token);
  assert.equal(await cache.get(), token);
  assert.equal(calls, 1);

  // Within the minimum-remaining window the token is treated as stale.
  now = 600_000 - TOKEN_MIN_REMAINING_MS + 1;
  assert.equal(cache.peek(), "");
  await cache.get();
  assert.equal(calls, 2);
});

test("concurrent gets share one fetch; failures resolve to empty", async () => {
  let calls = 0;
  const cache = new SocketTokenCache(async () => {
    calls += 1;
    throw new Error("network");
  });
  const [a, b] = await Promise.all([cache.get(), cache.get()]);
  assert.equal(a, "");
  assert.equal(b, "");
  assert.equal(calls, 1);
});

test("clear forces the next get to refetch", async () => {
  let calls = 0;
  const cache = new SocketTokenCache(async () => {
    calls += 1;
    return jwtWithExp(Math.floor(Date.now() / 1000) + 3600);
  });
  await cache.get();
  cache.clear();
  assert.equal(cache.peek(), "");
  await cache.get();
  assert.equal(calls, 2);
});

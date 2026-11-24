import test from "node:test";
import assert from "node:assert/strict";
import {
  collectUnreadReplyIds,
  isAdminStartedThread,
  isUnreadReply,
} from "../features/support/support-unread";
import type { SupportMessage } from "../features/support/support.types";
import { toPaginated } from "../lib/http/pagination";
import { formatRelativeTime } from "../lib/utils/relative-time";

function message(overrides: Partial<SupportMessage>): SupportMessage {
  return {
    id: "m1",
    userId: "u1",
    category: "FEEDBACK",
    message: "Hello",
    status: "OPEN",
    adminReply: null,
    repliedAt: null,
    repliedById: null,
    playerSeenAt: null,
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-11-20T10:00:00.000Z",
    ...overrides,
  };
}

test("replies are unread until seen after the reply time", () => {
  const replied = { status: "REPLIED", adminReply: "Hi", repliedAt: "2026-11-21T10:00:00.000Z" };
  assert.equal(isUnreadReply(message({ ...replied })), true);
  assert.equal(isUnreadReply(message({ ...replied, playerSeenAt: "2026-11-21T09:00:00.000Z" })), true);
  assert.equal(isUnreadReply(message({ ...replied, playerSeenAt: "2026-11-21T11:00:00.000Z" })), false);
  assert.equal(isUnreadReply(message({ status: "OPEN" })), false);
  assert.deepEqual(
    [...collectUnreadReplyIds([message({ id: "a", ...replied }), message({ id: "b" })])],
    ["a"],
  );
});

test("admin-started threads are detected", () => {
  assert.equal(isAdminStartedThread(message({ message: "Message from admin", adminReply: "Hi" })), true);
  assert.equal(isAdminStartedThread(message({ message: "Message from admin" })), false);
  assert.equal(isAdminStartedThread(message({ adminReply: "Hi" })), false);
});

test("pagination maps backend totalItems and plain arrays", () => {
  const paged = toPaginated(
    { items: [1, 2], pagination: { page: 2, pageSize: 2, totalItems: 5, totalPages: 3 } as never },
    1,
    20,
  );
  assert.deepEqual(paged.pagination, { page: 2, pageSize: 2, total: 5, totalPages: 3 });
  assert.deepEqual(toPaginated([1, 2, 3], 1, 20).pagination, { page: 1, pageSize: 20, total: 3, totalPages: 1 });
  assert.deepEqual(toPaginated(null, 1, 20).items, []);
});

test("relative time is short and switches to a date after a week", () => {
  const now = Date.parse("2026-11-24T12:00:00.000Z");
  assert.match(formatRelativeTime(now - 30_000, "en", now), /now/i);
  assert.match(formatRelativeTime(now - 5 * 60_000, "en", now), /5 min/);
  assert.match(formatRelativeTime(now - 3 * 3_600_000, "en", now), /3 hr/);
  assert.match(formatRelativeTime(now - 10 * 86_400_000, "en", now), /2026/);
  assert.equal(formatRelativeTime("not a date", "en", now), "");
});

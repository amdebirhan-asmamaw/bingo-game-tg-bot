import test from "node:test";
import assert from "node:assert/strict";
import {
  applyIncomingBroadcast,
  applyRemindedBroadcast,
  applyRemovedBroadcast,
  EMPTY_INBOX,
  inboxBadge,
  normalizeBroadcast,
  normalizeInbox,
  readRemovedId,
} from "../features/notifications/notifications.cache";

const b = (id: string, category: string, extra: Record<string, unknown> = {}) =>
  normalizeBroadcast({ id, title: id, body: "", category, createdAt: "2026-11-24T00:00:00Z", ...extra })!;

test("normalizeInbox moves FORCED items out of the list and recounts", () => {
  const inbox = normalizeInbox({
    broadcasts: [b("a", "DISMISSIBLE"), b("p", "PERSISTENT"), { id: "f", category: "FORCED" }],
    forcedBroadcast: null,
    unreadCount: 99,
  });
  assert.deepEqual(inbox.broadcasts.map((x) => x.id), ["a", "p"]);
  assert.equal(inbox.forcedBroadcast?.id, "f");
  assert.equal(inbox.unreadCount, 1);
  assert.deepEqual(normalizeInbox(null), EMPTY_INBOX);
});

test("incoming FORCED without forcedLive is treated as live; forcedLive false clears it", () => {
  const live = applyIncomingBroadcast(EMPTY_INBOX, b("f", "FORCED"));
  assert.equal(live.forcedBroadcast?.id, "f");
  assert.equal(live.broadcasts.length, 0);
  assert.equal(applyIncomingBroadcast(live, b("f", "FORCED", { forcedLive: false })).forcedBroadcast, null);
});

test("incoming and reminded notices go to the top without duplicates", () => {
  let inbox = applyIncomingBroadcast(EMPTY_INBOX, b("a", "DISMISSIBLE"));
  inbox = applyIncomingBroadcast(inbox, b("b", "PERSISTENT"));
  inbox = applyRemindedBroadcast(inbox, b("a", "DISMISSIBLE"));
  assert.deepEqual(inbox.broadcasts.map((x) => x.id), ["a", "b"]);
  assert.equal(inbox.unreadCount, 1);
  assert.equal(applyRemindedBroadcast(inbox, b("f", "FORCED")), inbox);
});

test("removal handles list items, forced notices and payload shapes", () => {
  let inbox = applyIncomingBroadcast(EMPTY_INBOX, b("a", "DISMISSIBLE"));
  inbox = applyIncomingBroadcast(inbox, b("f", "FORCED"));
  inbox = applyRemovedBroadcast(inbox, "f");
  assert.equal(inbox.forcedBroadcast, null);
  assert.equal(applyRemovedBroadcast(inbox, "a").unreadCount, 0);
  assert.equal(readRemovedId({ id: "x" }), "x");
  assert.equal(readRemovedId([{ broadcastId: "y" }]), "y");
  assert.equal(readRemovedId({}), null);
});

test("badge prefers dismissible count, then pinned count", () => {
  const pinnedOnly = applyIncomingBroadcast(EMPTY_INBOX, b("p", "PERSISTENT"));
  assert.deepEqual(inboxBadge(pinnedOnly), { count: 1, urgent: false });
  assert.deepEqual(inboxBadge(applyIncomingBroadcast(pinnedOnly, b("a", "DISMISSIBLE"))), { count: 1, urgent: true });
  assert.deepEqual(inboxBadge(undefined), { count: 0, urgent: false });
});

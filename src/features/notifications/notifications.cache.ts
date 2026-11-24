/**
 * Pure helpers for the announcements inbox cache (`GET /notifications/broadcasts`)
 * and its realtime events. Mirrors the mobile app's broadcasts provider.
 */
import type { AdminBroadcast, BroadcastCategory, BroadcastsInboxResponse } from "./notifications.types";

export const EMPTY_INBOX: BroadcastsInboxResponse = {
  broadcasts: [],
  forcedBroadcast: null,
  unreadCount: 0,
};

const CATEGORIES: readonly BroadcastCategory[] = ["DISMISSIBLE", "PERSISTENT", "FORCED"];

export function normalizeBroadcast(raw: unknown): AdminBroadcast | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !r.id) return null;
  const category = String(r.category ?? "DISMISSIBLE").toUpperCase() as BroadcastCategory;
  return {
    id: r.id,
    title: typeof r.title === "string" ? r.title : "",
    body: typeof r.body === "string" ? r.body : "",
    category: CATEGORIES.includes(category) ? category : "DISMISSIBLE",
    // A FORCED broadcast is live unless explicitly switched off.
    forcedLive: category === "FORCED" ? r.forcedLive !== false : false,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : new Date().toISOString(),
  };
}

function countDismissible(broadcasts: readonly AdminBroadcast[]): number {
  return broadcasts.filter((b) => b.category === "DISMISSIBLE").length;
}

function withList(inbox: BroadcastsInboxResponse, broadcasts: AdminBroadcast[]): BroadcastsInboxResponse {
  return { ...inbox, broadcasts, unreadCount: countDismissible(broadcasts) };
}

/** Normalizes the API response; any FORCED item in the list moves to `forcedBroadcast`. */
export function normalizeInbox(raw: unknown): BroadcastsInboxResponse {
  if (!raw || typeof raw !== "object") return EMPTY_INBOX;
  const r = raw as Record<string, unknown>;
  const list = (Array.isArray(r.broadcasts) ? r.broadcasts : [])
    .map(normalizeBroadcast)
    .filter((b): b is AdminBroadcast => b !== null);
  const forcedFromList = list.find((b) => b.category === "FORCED" && b.forcedLive) ?? null;
  const forced = normalizeBroadcast(r.forcedBroadcast);
  return withList(
    { broadcasts: [], forcedBroadcast: forced?.forcedLive ? forced : forcedFromList, unreadCount: 0 },
    list.filter((b) => b.category !== "FORCED"),
  );
}

/** `admin:broadcast` — new notice, or a FORCED notice switched live/off. */
export function applyIncomingBroadcast(
  inbox: BroadcastsInboxResponse,
  broadcast: AdminBroadcast,
): BroadcastsInboxResponse {
  if (broadcast.category === "FORCED") {
    if (broadcast.forcedLive) return { ...inbox, forcedBroadcast: broadcast };
    return inbox.forcedBroadcast?.id === broadcast.id ? { ...inbox, forcedBroadcast: null } : inbox;
  }
  const rest = inbox.broadcasts.filter((b) => b.id !== broadcast.id);
  return withList(inbox, [broadcast, ...rest]);
}

/** `admin:broadcast_remind` — move the notice back to the top (it was un-dismissed). */
export function applyRemindedBroadcast(
  inbox: BroadcastsInboxResponse,
  broadcast: AdminBroadcast,
): BroadcastsInboxResponse {
  if (broadcast.category === "FORCED") return inbox;
  return applyIncomingBroadcast(inbox, broadcast);
}

/** `admin:broadcast_removed` / local dismiss. */
export function applyRemovedBroadcast(inbox: BroadcastsInboxResponse, id: string): BroadcastsInboxResponse {
  const next = withList(
    inbox,
    inbox.broadcasts.filter((b) => b.id !== id),
  );
  return inbox.forcedBroadcast?.id === id ? { ...next, forcedBroadcast: null } : next;
}

/** Removal payloads arrive as `{id}` or `{broadcastId}` (possibly wrapped in an array). */
export function readRemovedId(raw: unknown): string | null {
  const payload = Array.isArray(raw) ? raw[0] : raw;
  if (!payload || typeof payload !== "object") return null;
  const r = payload as Record<string, unknown>;
  const id = r.id ?? r.broadcastId;
  return typeof id === "string" && id ? id : null;
}

export interface InboxBadge {
  /** Number to show (dismissible first, otherwise pinned); 0 hides the badge. */
  count: number;
  /** Dismissible notices need attention (red + blinking); pinned-only shows gold. */
  urgent: boolean;
}

export function inboxBadge(inbox: BroadcastsInboxResponse | null | undefined): InboxBadge {
  if (!inbox) return { count: 0, urgent: false };
  const dismissible = countDismissible(inbox.broadcasts);
  if (dismissible > 0) return { count: dismissible, urgent: true };
  const pinned = inbox.broadcasts.filter((b) => b.category === "PERSISTENT").length;
  return { count: pinned, urgent: false };
}

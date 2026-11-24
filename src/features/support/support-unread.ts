import { ADMIN_STARTED_THREAD_MESSAGE, type SupportMessage } from "./support.types";

/**
 * A reply is unread when it exists and the player has not seen it since it was
 * written (mirrors the backend unread-count query).
 */
export function isUnreadReply(message: SupportMessage): boolean {
  if (!message.adminReply || message.status !== "REPLIED") return false;
  if (!message.playerSeenAt) return true;
  if (!message.repliedAt) return false;
  return new Date(message.repliedAt).getTime() > new Date(message.playerSeenAt).getTime();
}

export function collectUnreadReplyIds(messages: readonly SupportMessage[]): Set<string> {
  return new Set(messages.filter(isUnreadReply).map((m) => m.id));
}

/** Threads opened by an admin have no real player message. */
export function isAdminStartedThread(message: SupportMessage): boolean {
  return Boolean(message.adminReply) && message.message.trim() === ADMIN_STARTED_THREAD_MESSAGE;
}

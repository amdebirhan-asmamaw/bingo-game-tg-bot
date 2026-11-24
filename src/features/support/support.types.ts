export type SupportCategory = "FEEDBACK" | "COMPLAINT" | "ADVICE" | "OTHER";

export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  "FEEDBACK",
  "COMPLAINT",
  "ADVICE",
  "OTHER",
];

/** Backend `PlayerSupportStatus`. */
export type SupportStatus = "OPEN" | "REPLIED" | "CLOSED";

export interface SupportMessage {
  id: string;
  userId: string;
  category: SupportCategory;
  message: string;
  status: SupportStatus | string;
  adminReply: string | null;
  repliedAt: string | null;
  repliedById: string | null;
  playerSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupportMessageDto {
  category: SupportCategory;
  message: string;
}

export const SUPPORT_MESSAGE_MAX_LENGTH = 1000;

/** Player-side text the backend stores when an admin starts a thread. */
export const ADMIN_STARTED_THREAD_MESSAGE = "Message from admin";

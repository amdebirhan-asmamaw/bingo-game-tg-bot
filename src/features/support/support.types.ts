export type SupportCategory = "FEEDBACK" | "COMPLAINT" | "ADVICE" | "OTHER";

export type SupportStatus = "NEW" | "IN_PROGRESS" | "REPLIED" | "RESOLVED" | string;

export interface SupportMessage {
  id: string;
  userId: string;
  category: SupportCategory;
  message: string;
  status: SupportStatus;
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

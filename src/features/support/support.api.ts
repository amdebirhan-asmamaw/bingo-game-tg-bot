import { apiClient } from "@/lib/http/api-client";
import { toPaginated } from "@/lib/http/pagination";
import type { PaginatedResponse } from "@/types/pagination.types";
import type { CreateSupportMessageDto, SupportMessage } from "./support.types";

export const supportApi = {
  async createMessage(payload: CreateSupportMessageDto): Promise<SupportMessage> {
    const { data } = await apiClient.post<SupportMessage>("/support/messages", {
      category: payload.category,
      message: payload.message.trim(),
    });
    return data;
  },

  /** Newest first (backend order). */
  async getMyMessages(page = 1, pageSize = 20): Promise<PaginatedResponse<SupportMessage>> {
    const { data } = await apiClient.get<PaginatedResponse<SupportMessage> | SupportMessage[]>(
      "/support/messages/me",
      { params: { page, pageSize }, headers: { "x-paginated": "true" } },
    );
    return toPaginated(data, page, pageSize);
  },

  async getUnreadReplyCount(): Promise<number> {
    const { data } = await apiClient.get<{ count?: number }>("/support/messages/me/unread-count");
    return Number(data?.count ?? 0);
  },

  async markSeen(): Promise<{ updated: number }> {
    const { data } = await apiClient.post<{ updated?: number }>("/support/messages/me/mark-seen", {});
    return { updated: Number(data?.updated ?? 0) };
  },
};

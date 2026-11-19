import { apiClient } from "@/lib/http/api-client";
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

  async getMyMessages(page = 1, pageSize = 20): Promise<PaginatedResponse<SupportMessage>> {
    const { data } = await apiClient.get<
      PaginatedResponse<SupportMessage> | SupportMessage[]
    >("/support/messages/me", {
      params: { page, pageSize },
      headers: { "x-paginated": "true" },
    });

    if (Array.isArray(data)) {
      return {
        items: data,
        pagination: {
          page,
          pageSize,
          total: data.length,
          totalPages: 1,
        },
      };
    }

    return (
      data || {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      }
    );
  },

  async getUnreadReplyCount(): Promise<number> {
    const { data } = await apiClient.get<{ count?: number }>(
      "/support/messages/me/unread-count",
    );
    return Number(data?.count ?? 0);
  },

  async markSeen(): Promise<{ updatedCount?: number }> {
    const { data } = await apiClient.post<{ updatedCount?: number }>(
      "/support/messages/me/mark-seen",
      {},
    );
    return data || {};
  },
};

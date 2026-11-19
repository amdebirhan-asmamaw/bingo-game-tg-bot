import { apiClient } from "@/lib/http/api-client";
import type { BroadcastsInboxResponse } from "./notifications.types";

export const notificationsApi = {
  async getBroadcasts(): Promise<BroadcastsInboxResponse> {
    const { data } = await apiClient.get<BroadcastsInboxResponse>("/notifications/broadcasts");
    return (
      data || {
        broadcasts: [],
        forcedBroadcast: null,
        unreadCount: 0,
      }
    );
  },

  async dismissBroadcast(id: string): Promise<{ success: boolean }> {
    const { data } = await apiClient.delete<{ success: boolean }>(
      `/notifications/broadcasts/${encodeURIComponent(id)}`,
    );
    return data || { success: true };
  },
};

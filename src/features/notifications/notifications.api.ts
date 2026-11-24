import { apiClient } from "@/lib/http/api-client";
import { normalizeInbox } from "./notifications.cache";
import type { BroadcastsInboxResponse } from "./notifications.types";

export const notificationsApi = {
  async getBroadcasts(): Promise<BroadcastsInboxResponse> {
    const { data } = await apiClient.get<unknown>("/notifications/broadcasts");
    return normalizeInbox(data);
  },

  /** Only DISMISSIBLE broadcasts can be dismissed (backend returns 400 otherwise). */
  async dismissBroadcast(id: string): Promise<void> {
    await apiClient.delete(`/notifications/broadcasts/${encodeURIComponent(id)}`);
  },
};

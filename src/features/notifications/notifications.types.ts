export type BroadcastCategory = "DISMISSIBLE" | "PERSISTENT" | "FORCED" | string;

export interface AdminBroadcast {
  id: string;
  title: string;
  body: string;
  category: BroadcastCategory;
  forcedLive: boolean;
  playerCanDismiss: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface BroadcastsInboxResponse {
  broadcasts: AdminBroadcast[];
  forcedBroadcast: AdminBroadcast | null;
  unreadCount: number;
}

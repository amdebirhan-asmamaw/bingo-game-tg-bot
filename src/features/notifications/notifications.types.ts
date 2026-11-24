export type BroadcastCategory = "DISMISSIBLE" | "PERSISTENT" | "FORCED";

export interface AdminBroadcast {
  id: string;
  title: string;
  body: string;
  category: BroadcastCategory;
  /** Only meaningful for FORCED: true while the blocking notice is active. */
  forcedLive: boolean;
  createdAt: string;
}

export interface BroadcastsInboxResponse {
  /** DISMISSIBLE + PERSISTENT, newest first (FORCED never appears here). */
  broadcasts: AdminBroadcast[];
  forcedBroadcast: AdminBroadcast | null;
  /** Number of DISMISSIBLE broadcasts (the badge count). */
  unreadCount: number;
}

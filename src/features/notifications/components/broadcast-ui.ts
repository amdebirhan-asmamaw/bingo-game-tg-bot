import { Bell, Megaphone, Pin, type LucideIcon } from "lucide-react";
import type { BroadcastCategory } from "../notifications.types";

/** Per-category look, matching mobile: dismissible = gold bell, pinned = pin, forced = campaign. */
export const BROADCAST_STYLE: Record<
  BroadcastCategory,
  { icon: LucideIcon; labelKey: string; accent: string; iconWrap: string }
> = {
  DISMISSIBLE: {
    icon: Bell,
    labelKey: "announcementsCategoryNotice",
    accent: "bg-amber-500",
    iconWrap: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  PERSISTENT: {
    icon: Pin,
    labelKey: "adminMessagesPersistentBadge",
    accent: "bg-purple-600 dark:bg-purple-400",
    iconWrap: "bg-purple-600/15 text-purple-700 dark:text-purple-300",
  },
  FORCED: {
    icon: Megaphone,
    labelKey: "announcementsCategoryForced",
    accent: "bg-rose-500",
    iconWrap: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  },
};

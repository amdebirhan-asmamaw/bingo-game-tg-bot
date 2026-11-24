"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { broadcastBannerStore, useBroadcastBannerId } from "../broadcast-banner-store";
import { useBroadcastsQuery, useDismissBroadcastMutation } from "../notifications.queries";
import { BROADCAST_STYLE } from "./broadcast-ui";

/**
 * Shows the latest notice that arrived live. Hidden when it leaves the inbox or a
 * forced notice is active. Tap opens the inbox; X hides it (and dismisses it on
 * the server when it is dismissible).
 */
export function BroadcastTopBanner() {
  const t = useTranslations("messagesFlow");
  const router = useRouter();
  const bannerId = useBroadcastBannerId();
  const { data } = useBroadcastsQuery();
  const dismissMutation = useDismissBroadcastMutation();

  const item = bannerId ? data?.broadcasts.find((b) => b.id === bannerId) : undefined;
  if (!item || data?.forcedBroadcast) return null;

  const style = BROADCAST_STYLE[item.category];
  const Icon = style.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-4 mt-2 flex items-center gap-3 overflow-hidden rounded-2xl border border-border bg-card pr-2 shadow-sm"
    >
      <span className={cn("h-full w-1 self-stretch", style.accent)} aria-hidden="true" />
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          broadcastBannerStore.clear(item.id);
          router.push("/notifications");
        }}
        className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 text-left"
        aria-label={t("announcementsOpenInbox")}
      >
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl", style.iconWrap)}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-extrabold text-foreground">{item.title}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{item.body}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          if (item.category === "DISMISSIBLE") dismissMutation.mutate(item.id);
          else broadcastBannerStore.clear(item.id);
        }}
        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground"
        aria-label={t("adminMessagesDismiss")}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

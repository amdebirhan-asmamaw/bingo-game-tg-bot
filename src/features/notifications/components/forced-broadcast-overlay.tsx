"use client";

import { Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { SupportContactLinks } from "@/features/support/components/support-contact-links";
import { useBroadcastsQuery } from "../notifications.queries";

/**
 * Blocking notice while an admin keeps a FORCED broadcast live. It cannot be
 * closed; it disappears when the admin turns it off. Support contacts are shown
 * inline because navigating away would leave the overlay on top.
 */
export function ForcedBroadcastOverlay() {
  const t = useTranslations("messagesFlow");
  const { data } = useBroadcastsQuery();
  const forced = data?.forcedBroadcast;
  if (!forced?.forcedLive) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="forced-broadcast-title"
      aria-describedby="forced-broadcast-body"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-5 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-3xl border border-rose-500/35 bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/15 text-rose-500">
          <Megaphone className="h-7 w-7" aria-hidden="true" />
        </div>
        <span className="inline-block rounded-full bg-rose-500/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-400">
          {t("announcementsForcedTitle")}
        </span>
        <h2 id="forced-broadcast-title" className="mt-3 text-lg font-black text-foreground">
          {forced.title}
        </h2>
        <p
          id="forced-broadcast-body"
          className="mt-2 max-h-[40vh] overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-muted-foreground"
        >
          {forced.body}
        </p>
        <p className="mt-4 rounded-xl bg-surface-raised px-3 py-2 text-[11px] text-muted-foreground">
          {t("adminMessagesForcedHint")}
        </p>
        <div className="mt-4 space-y-2 text-left">
          <p className="text-[11px] font-bold text-muted-foreground">{t("announcementsForcedContact")}</p>
          <SupportContactLinks compact />
        </div>
      </div>
    </div>
  );
}

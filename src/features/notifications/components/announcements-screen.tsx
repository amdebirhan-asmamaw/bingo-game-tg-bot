"use client";

import { Bell, RefreshCw, Settings2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { formatRelativeTime } from "@/lib/utils/relative-time";
import { useBroadcastsQuery, useDismissBroadcastMutation } from "../notifications.queries";
import type { AdminBroadcast } from "../notifications.types";
import { BROADCAST_STYLE } from "./broadcast-ui";

function AnnouncementRow({ item, locale }: { item: AdminBroadcast; locale: string }) {
  const t = useTranslations("messagesFlow");
  // One mutation per row so dismissing one notice never blocks the others.
  const dismiss = useDismissBroadcastMutation();
  const style = BROADCAST_STYLE[item.category];
  const Icon = style.icon;

  return (
    <li className="relative flex gap-3 overflow-hidden rounded-2xl border border-border bg-card p-3.5 pl-4 shadow-sm">
      <span className={cn("absolute inset-y-0 left-0 w-1", style.accent)} aria-hidden="true" />
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", style.iconWrap)}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-black text-foreground">{item.title}</p>
          {item.category === "DISMISSIBLE" ? (
            <button
              type="button"
              disabled={dismiss.isPending}
              onClick={() => {
                haptics.selection();
                dismiss.mutate(item.id);
              }}
              className="-mr-1 -mt-1 shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground disabled:opacity-40"
              aria-label={t("adminMessagesDismiss")}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <p className="whitespace-pre-line break-words text-xs leading-relaxed text-muted-foreground">{item.body}</p>
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <span className="rounded-md bg-surface-raised px-1.5 py-0.5 font-black uppercase">{t(style.labelKey)}</span>
          <time dateTime={item.createdAt}>{formatRelativeTime(item.createdAt, locale)}</time>
        </div>
      </div>
    </li>
  );
}

export function AnnouncementsScreen() {
  const t = useTranslations("messagesFlow");
  const locale = useLocale();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data, isLoading, isError, isFetching, refetch } = useBroadcastsQuery();
  const broadcasts = data?.broadcasts ?? [];

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("adminMessagesTitle")}
        subtitle={t("announcementsSubtitle")}
        fallbackHref="/play"
        rightSlot={
          <div className="flex items-center gap-1.5">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  void refetch();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card"
                aria-label={t("historyRefresh")}
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} aria-hidden="true" />
              </button>
            ) : null}
            <Link
              href="/settings/notifications"
              onClick={() => haptics.selection()}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card"
              aria-label={t("notifSettingsTitle")}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-surface-raised text-primary dark:text-gold">
            <Bell className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-black text-foreground">{t("announcementsSignIn")}</p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 w-full rounded-xl bg-amber-500 py-3 text-xs font-black text-slate-950 shadow-sm active:scale-[0.98]"
          >
            {t("supportSignIn")}
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-3" aria-label={t("adminMessagesLoading")}>
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-2xl border border-border bg-card" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-border bg-card p-5 text-center text-xs text-muted-foreground">
          <p>{t("adminMessagesLoadError")}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-2 font-black text-primary underline dark:text-gold"
          >
            {t("retry")}
          </button>
        </div>
      ) : broadcasts.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <Bell className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs font-bold text-muted-foreground">{t("adminMessagesEmpty")}</p>
        </div>
      ) : (
        <>
          <p className="px-1 text-[11px] font-semibold text-muted-foreground">
            {t("adminMessagesCount", { count: broadcasts.length })}
          </p>
          <ul className="space-y-2.5">
            {broadcasts.map((item) => (
              <AnnouncementRow key={item.id} item={item} locale={locale} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

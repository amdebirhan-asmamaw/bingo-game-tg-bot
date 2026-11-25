"use client";

import React from "react";
import { Bell, CheckCheck, Megaphone, ShieldAlert, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import {
  useBroadcastsQuery,
  useDismissBroadcastMutation,
} from "@/features/notifications";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { Link } from "@/i18n/navigation";

export default function NotificationsPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data, isLoading, isError, refetch } = useBroadcastsQuery();
  const dismissMutation = useDismissBroadcastMutation();

  const broadcasts = data?.broadcasts ?? [];
  const forced = data?.forcedBroadcast;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("notifications")}
        subtitle="Official house announcements & game alerts"
        fallbackHref="/play"
        rightSlot={
          <Link
            href="/settings/notifications"
            onClick={() => haptics.selection()}
            className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-primary dark:text-gold hover:bg-surface-raised transition-colors"
          >
            {t("notificationsPreferences")}
          </Link>
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised text-primary dark:text-gold border border-border">
            <Bell className="h-6 w-6" />
          </div>
          <p className="text-sm font-black text-foreground">{t("signInToViewNotifications")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Receive broadcast updates, cashback alerts, and round reminders.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 w-full rounded-xl bg-amber-500 py-3 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-400 active:scale-[0.98]"
          >
            {t("signIn")}
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-center">
          <p className="text-xs font-bold text-rose-500">Failed to load notifications</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-2 rounded-xl bg-card px-3 py-1.5 text-xs font-bold text-foreground border border-border"
          >
            {t("retry")}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {forced && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Priority Notice
                    </span>
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {new Date(forced.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-black text-foreground">{forced.title}</h3>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                    {forced.body}
                  </p>
                </div>
              </div>
            </div>
          )}

          {broadcasts.length === 0 ? (
            <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised text-muted-foreground border border-border">
                <CheckCheck className="h-6 w-6" />
              </div>
              <p className="text-sm font-black text-foreground">{t("noBroadcasts")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                You are all caught up on house broadcasts and reminders.
              </p>
            </div>
          ) : (
            broadcasts.map((item) => {
              const canDismiss = item.category === "DISMISSIBLE";
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-gold/15 dark:text-gold">
                        <Megaphone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-foreground">
                            {item.title}
                          </span>
                          <span className="rounded-md bg-surface-raised px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                            {item.category}
                          </span>
                        </div>
                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                          {item.body}
                        </p>
                        <p className="mt-2 text-[10px] font-medium text-muted-foreground/80 tabular-nums">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {canDismiss && (
                      <button
                        type="button"
                        onClick={() => {
                          haptics.selection();
                          dismissMutation.mutate(item.id);
                        }}
                        disabled={dismissMutation.isPending}
                        className="shrink-0 rounded-xl border border-border bg-surface-raised p-2 text-muted-foreground hover:border-rose-500/30 hover:text-rose-500 transition-colors"
                        aria-label="Dismiss notification"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

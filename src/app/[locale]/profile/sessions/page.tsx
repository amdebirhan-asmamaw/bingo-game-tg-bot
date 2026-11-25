"use client";

import React from "react";
import { LogOut, ShieldAlert, Smartphone, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { useLogoutOtherSessionsMutation, useRevokeSessionMutation, useSessionsQuery } from "@/features/auth/auth.queries";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";

export default function ActiveSessionsPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data: sessions = [], isLoading, refetch } = useSessionsQuery(isAuthenticated);
  const revokeMutation = useRevokeSessionMutation();
  const logoutOthersMutation = useLogoutOtherSessionsMutation();

  const handleRevoke = async (id: string) => {
    haptics.selection();
    try {
      await revokeMutation.mutateAsync(id);
      const okMsg = "Session revoked";
      toast.success(okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to revoke session";
      toast.error(errMsg);
    }
  };

  const handleLogoutOthers = async () => {
    haptics.notification("warning");
    try {
      const res = await logoutOthersMutation.mutateAsync();
      const okMsg =
        res.message || `Logged out ${res.revokedCount ?? 0} other active session(s)`;
      toast.success(okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to log out other devices";
      toast.error(errMsg);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("activeSessions")}
        subtitle="Manage signed-in devices & refresh tokens"
        fallbackHref="/settings"
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">Sign in to inspect your sessions</p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            {t("signIn")}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3.5 shadow-sm">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-foreground">Security Action</p>
              <p className="text-[10px] text-muted-foreground">
                Revoke all devices except this browser/Mini App
              </p>
            </div>
            <button
              type="button"
              disabled={logoutOthersMutation.isPending || sessions.length <= 1}
              onClick={() => void handleLogoutOthers()}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-[11px] font-black text-white hover:bg-rose-500 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log Out Others</span>
            </button>
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-border bg-card"
                />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center">
              <ShieldAlert className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-2 text-xs font-bold text-foreground">No session details returned</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-3 rounded-xl border border-border bg-surface-raised px-4 py-1.5 text-xs font-bold"
              >
                Refresh
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-sm"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        s.isCurrent
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-surface-raised text-muted-foreground border border-border"
                      }`}
                    >
                      <Smartphone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-extrabold text-foreground">
                          {s.deviceLabel || "Telegram / Web Session"}
                        </p>
                        {s.platform && (
                          <span className="rounded-md border border-border bg-surface-raised px-1.5 py-0.2 text-[9px] font-bold uppercase text-muted-foreground">
                            {s.platform}
                          </span>
                        )}
                        {s.isCurrent && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-500">
                            Current
                          </span>
                        )}
                      </div>
                      {s.userAgent && (
                        <p className="truncate text-[10px] text-muted-foreground">
                          {s.userAgent}
                        </p>
                      )}
                      <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                        Active:{" "}
                        {new Date(s.lastUsedAt || s.lastActiveAt || s.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {!s.isCurrent && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(s.id)}
                      disabled={revokeMutation.isPending}
                      className="shrink-0 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-500 hover:bg-rose-500/15"
                      aria-label="Revoke session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

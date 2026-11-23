"use client";

import React, { useState, useEffect } from "react";
import { Bell, CheckCircle2, Radio, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import {
  type GamePushMode,
  type LocalNotificationPreferences,
  useUpdateNotificationPreferencesMutation,
} from "@/features/settings";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";

const LOCAL_PREF_KEY = "fb_notification_preferences";

function getInitialPrefs(): LocalNotificationPreferences {
  if (typeof window === "undefined") {
    return {
      gamePushMode: "REGISTERED_ONLY",
      newRoundAlert: true,
      depositStatusAlert: true,
      withdrawalStatusAlert: true,
      supportReplyAlert: true,
    };
  }
  try {
    const raw = localStorage.getItem(LOCAL_PREF_KEY);
    if (!raw) {
      return {
        gamePushMode: "REGISTERED_ONLY",
        newRoundAlert: true,
        depositStatusAlert: true,
        withdrawalStatusAlert: true,
        supportReplyAlert: true,
      };
    }
    return {
      gamePushMode: "REGISTERED_ONLY",
      newRoundAlert: true,
      depositStatusAlert: true,
      withdrawalStatusAlert: true,
      supportReplyAlert: true,
      ...(JSON.parse(raw) as Partial<LocalNotificationPreferences>),
    };
  } catch {
    return {
      gamePushMode: "REGISTERED_ONLY",
      newRoundAlert: true,
      depositStatusAlert: true,
      withdrawalStatusAlert: true,
      supportReplyAlert: true,
    };
  }
}

const PUSH_MODE_OPTIONS: Array<{
  mode: GamePushMode;
  title: string;
  description: string;
}> = [
  {
    mode: "ALWAYS",
    title: "All Live Game Alerts",
    description: "Receive notifications whenever a new round opens or Big Game starts.",
  },
  {
    mode: "REGISTERED_ONLY",
    title: "Joined Rounds Only",
    description: "Only notify when a round you bought cartelas for is starting.",
  },
  {
    mode: "OFF",
    title: "Mute Game Pushes",
    description: "Disable live game push reminders (wallet & security alerts remain active).",
  },
];

export default function NotificationPreferencesPage() {
  const t = useTranslations();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const mutation = useUpdateNotificationPreferencesMutation();

  const [prefs, setPrefs] = useState<LocalNotificationPreferences>(() => {
    const initial = getInitialPrefs();
    if (user?.gamePushMode) {
      initial.gamePushMode = user.gamePushMode;
    }
    return initial;
  });

  useEffect(() => {
    if (user?.gamePushMode && user.gamePushMode !== prefs.gamePushMode) {
      setPrefs((prev) => ({ ...prev, gamePushMode: user.gamePushMode! }));
    }
  }, [user?.gamePushMode]);

  const persistLocal = (next: LocalNotificationPreferences) => {
    setPrefs(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LOCAL_PREF_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
    }
  };

  const handleModeSelect = async (mode: GamePushMode) => {
    haptics.selection();
    if (!isAuthenticated) {
      openAuthModal();
      return;
    }

    const previous = prefs.gamePushMode;
    persistLocal({ ...prefs, gamePushMode: mode });

    try {
      await mutation.mutateAsync(mode);
      const savedMsg = "Notification preference updated";
      toast.success(savedMsg);
    } catch (err) {
      persistLocal({ ...prefs, gamePushMode: previous });
      const errMsg =
        err instanceof Error ? err.message : "Failed to save notification preference";
      toast.error(errMsg);
    }
  };

  const toggleAlertKey = (
    key: keyof Omit<LocalNotificationPreferences, "gamePushMode">,
  ) => {
    haptics.selection();
    persistLocal({ ...prefs, [key]: !prefs[key] });
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("notificationPreferences")}
        subtitle="Manage game reminders & alert channels"
        fallbackHref="/settings"
      />

      {/* Server-synced Game Push Mode */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary dark:text-gold" />
          <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            Server Game Push Mode
          </h2>
        </div>

        <div className="space-y-2">
          {PUSH_MODE_OPTIONS.map((opt) => {
            const active = prefs.gamePushMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                disabled={mutation.isPending}
                onClick={() => void handleModeSelect(opt.mode)}
                className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? "border-amber-500/60 bg-amber-500/10"
                    : "border-border bg-surface-raised/60 hover:border-border/80"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-foreground">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {opt.description}
                  </p>
                </div>
                {active && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* In-App Alert Toggles */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 px-4 py-3 bg-surface-raised/40">
          <Bell className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h2 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            In-App Banner & Toast Alerts
          </h2>
        </div>

        {[
          {
            key: "newRoundAlert" as const,
            title: "New Round Opening Toast",
            desc: "Highlight when registration opens for a fresh bingo round",
          },
          {
            key: "depositStatusAlert" as const,
            title: "Deposit Verification Updates",
            desc: "Show instant confirmation when Telebirr / CBE deposit clears",
          },
          {
            key: "withdrawalStatusAlert" as const,
            title: "Withdrawal Payout Updates",
            desc: "Alert when your withdrawal moves to approved or completed",
          },
          {
            key: "supportReplyAlert" as const,
            title: "Support Reply Badge",
            desc: "Display unread badge when support responds to your message",
          },
        ].map((item) => {
          const checked = prefs[item.key];
          return (
            <div key={item.key} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">{item.title}</p>
                <p className="text-[10px] text-muted-foreground">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => toggleAlertKey(item.key)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  checked ? "bg-emerald-500" : "bg-surface-raised border border-border"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    checked ? "left-[21px]" : "left-0.5"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
        <span>
          Server push settings sync directly with your Friends Bingo account across sessions.
        </span>
      </div>
    </div>
  );
}

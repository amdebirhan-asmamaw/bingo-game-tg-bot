"use client";

import { Bot, CheckCircle2, Loader2, Radio } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { appConfig } from "@/config/app-config";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";
import { useUpdateNotificationPreferencesMutation } from "../settings.queries";
import type { GamePushMode } from "../settings.types";

const MODES: readonly GamePushMode[] = ["ALWAYS", "REGISTERED_ONLY", "OFF"];
const DEFAULT_MODE: GamePushMode = "REGISTERED_ONLY";

function openBot(username: string) {
  const url = `https://t.me/${encodeURIComponent(username)}`;
  const webApp = getTelegramWebApp();
  if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Account-wide game alert mode (`PATCH /users/me/notification-preferences`), the
 * only notification setting the backend stores. Alerts reach Mini App players
 * through the Telegram bot; wallet and support alerts are always sent.
 */
export function NotificationSettingsScreen() {
  const t = useTranslations("messagesFlow");
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const mutation = useUpdateNotificationPreferencesMutation();
  const current = user?.gamePushMode ?? DEFAULT_MODE;
  const botUsername = appConfig.telegramBotUsername;

  const select = (mode: GamePushMode) => {
    haptics.selection();
    if (!isAuthenticated) {
      openAuthModal();
      return;
    }
    if (mode === current || mutation.isPending) return;
    mutation.mutate(mode, {
      onSuccess: () => toast.success(t("notifSettingsSaved")),
      onError: () => toast.error(t("notifSettingsSaveFailed")),
    });
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader title={t("notifSettingsTitle")} subtitle={t("notifSettingsSubtitle")} fallbackHref="/settings" />

      <section className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
          <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            {t("notifSettingsGameAlertsTitle")}
          </h2>
        </div>
        <div role="radiogroup" aria-label={t("notifSettingsGameAlertsTitle")} className="space-y-2">
          {MODES.map((mode) => {
            const active = current === mode;
            const saving = mutation.isPending && mutation.variables === mode;
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => select(mode)}
                className={cn(
                  "flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                  active ? "border-amber-500/60 bg-amber-500/10" : "border-border bg-surface-raised/60",
                )}
              >
                <span className="min-w-0">
                  <span className="block text-xs font-extrabold text-foreground">{t(`gamePushMode${mode}`)}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">
                    {t(`gamePushMode${mode}Description`)}
                  </span>
                </span>
                {saving ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-amber-500" aria-hidden="true" />
                ) : active ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2 rounded-3xl border border-sky-500/30 bg-sky-500/5 p-4">
        <div className="flex items-start gap-2.5">
          <Bot className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <div className="space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <p>{t("notifSettingsTelegramNote")}</p>
            <p>{t("notifSettingsTelegramBlocked")}</p>
          </div>
        </div>
        {botUsername ? (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openBot(botUsername);
            }}
            className="w-full rounded-2xl border border-sky-500/40 bg-sky-500/10 py-2.5 text-xs font-black text-sky-700 dark:text-sky-300"
          >
            {t("notifSettingsOpenBot")} (@{botUsername})
          </button>
        ) : null}
      </section>
    </div>
  );
}

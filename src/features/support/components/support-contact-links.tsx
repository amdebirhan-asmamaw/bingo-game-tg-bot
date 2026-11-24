"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";
import { useSupportConfigQuery } from "@/features/settings/settings.queries";

function openTelegramChat(username: string) {
  const url = `https://t.me/${encodeURIComponent(username)}`;
  const webApp = getTelegramWebApp();
  if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Admin-configured support contacts (`GET /games/support-config`): call buttons
 * for each phone number and a Telegram chat button. Renders nothing until loaded
 * or when nothing is configured.
 */
export function SupportContactLinks({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useTranslations("messagesFlow");
  const { data: config } = useSupportConfigQuery();
  const phones = [config?.phoneNumber1, config?.phoneNumber2].filter((p): p is string => Boolean(p));
  const telegramUsername = config?.telegramUsername;

  if (phones.length === 0 && !telegramUsername) return null;

  const buttonClass = cn(
    "flex items-center justify-center gap-2 rounded-2xl border px-3 font-black transition active:scale-[0.98]",
    compact ? "py-2 text-[11px]" : "py-3 text-xs",
  );

  return (
    <div className={cn("grid gap-2", phones.length + (telegramUsername ? 1 : 0) > 1 && "grid-cols-2", className)}>
      {telegramUsername ? (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            openTelegramChat(telegramUsername);
          }}
          className={cn(buttonClass, "col-span-full border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300")}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          {t("supportTelegramButton", { username: telegramUsername })}
        </button>
      ) : null}
      {phones.map((phone) => (
        <a
          key={phone}
          href={`tel:${phone.replace(/[^\d+]/g, "")}`}
          onClick={() => haptics.selection()}
          className={cn(buttonClass, "border-border bg-surface-raised text-foreground tabular-nums")}
        >
          <Phone className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          {phone}
        </a>
      ))}
    </div>
  );
}

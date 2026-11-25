"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { openTelegramLink } from "@/lib/telegram/telegram-sdk";
import { useSupportConfigQuery } from "@/features/settings/settings.queries";

const FALLBACK_SUPPORT_PHONES = ["0961355799", "0983299318"] as const;
const FALLBACK_TELEGRAM_USERNAME = "friendschewata";

function openTelegramChat(username: string) {
  const clean = username.replace(/^@/, "").trim();
  if (!clean) return;
  openTelegramLink(`https://t.me/${encodeURIComponent(clean)}`);
}

/**
 * Admin-configured support contacts (`GET /games/support-config`) with canonical
 * offline fallbacks so users always have working support links.
 */
export function SupportContactLinks({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const t = useTranslations("messagesFlow");
  const { data: config } = useSupportConfigQuery();
  const configuredPhones = [config?.phoneNumber1, config?.phoneNumber2].filter((p): p is string =>
    Boolean(p?.trim()),
  );
  const phones =
    configuredPhones.length > 0 ? configuredPhones : [...FALLBACK_SUPPORT_PHONES];
  const telegramUsername = (config?.telegramUsername || FALLBACK_TELEGRAM_USERNAME)
    .replace(/^@/, "")
    .trim();

  const buttonClass = cn(
    "flex items-center justify-center gap-2 rounded-2xl border px-3 font-black transition active:scale-[0.98]",
    compact ? "py-2 text-[11px]" : "py-3 text-xs",
  );

  return (
    <div
      className={cn(
        "grid gap-2",
        phones.length + (telegramUsername ? 1 : 0) > 1 && "grid-cols-2",
        className,
      )}
    >
      {telegramUsername ? (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            openTelegramChat(telegramUsername);
          }}
          className={cn(
            buttonClass,
            "col-span-full border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
          )}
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
          className={cn(
            buttonClass,
            "border-border bg-surface-raised text-foreground tabular-nums",
          )}
        >
          <Phone className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          {phone}
        </a>
      ))}
    </div>
  );
}

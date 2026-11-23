"use client";

import { useTranslations } from "next-intl";

const KNOWN_REASONS = new Set(["INVALID_PATTERN", "INVALID_LATE_CLAIM", "ALREADY_BLOCKED", "ALREADY_WINNER"]);

/** Why a card was blocked (backend `reasonCode`), localized. */
export function BlockReasonNote({
  reasonCode,
  ball,
}: {
  reasonCode: string | null;
  ball: { letter: string; number: number } | null;
}) {
  const t = useTranslations("arena");
  const key = reasonCode && KNOWN_REASONS.has(reasonCode) ? reasonCode : "UNKNOWN";
  return (
    <p className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
      {t(`blockReason.${key}`)}
      {ball ? ` · ${ball.letter}-${ball.number}` : ""}
    </p>
  );
}

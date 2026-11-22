"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Clock, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Link } from "@/i18n/navigation";
import type { DepositCard } from "../../hooks/use-deposit-flow";

function useSecondsUntil(target: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (target === null || target <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= target) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [target]);
  return target === null ? 0 : Math.max(0, Math.ceil((target - now) / 1000));
}

const TONES = {
  info: "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  danger: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
} as const;

export function DepositStatusCard({
  card,
  onCheckAgain,
  onRetry,
}: {
  card: DepositCard;
  onCheckAgain: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations("walletFlow");
  const retryAt = card.kind === "verificationPending" ? card.retryAt : null;
  const secondsLeft = useSecondsUntil(retryAt);

  if (card.kind === "none") return null;

  let tone: keyof typeof TONES = "info";
  let icon = <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />;
  let title = t("depositVerifying");
  let body: string | null = null;
  let action: ReactNode = null;

  switch (card.kind) {
    case "verificationPending":
      tone = "pending";
      icon = <Clock className="h-5 w-5" aria-hidden="true" />;
      title = t("depositVerificationInProgressTitle");
      body =
        card.attempt.code === "VERIFICATION_UNAVAILABLE"
          ? t("depositVerificationTemporaryUnavailable")
          : card.attempt.message || t("depositVerificationInProgressMessage");
      action = (
        <button
          type="button"
          disabled={secondsLeft > 0}
          onClick={onCheckAgain}
          className="rounded-xl bg-amber-500 px-3 py-2 text-[11px] font-black text-slate-950 disabled:opacity-50"
        >
          {secondsLeft > 0 ? `${t("depositCheckAgain")} (${secondsLeft})` : t("depositCheckAgain")}
        </button>
      );
      break;
    case "submitted":
      tone = "pending";
      icon = <Clock className="h-5 w-5" aria-hidden="true" />;
      title = t("depositPendingTitle");
      body = t("depositPendingMessage");
      action = (
        <Link href="/wallet/deposits" className="text-[11px] font-black underline underline-offset-2">
          {t("depositHistoryTitle")}
        </Link>
      );
      break;
    case "approved":
      tone = "success";
      icon = <CheckCircle2 className="h-5 w-5" aria-hidden="true" />;
      title = t("depositApprovedTitle");
      body = t("depositSuccessApproved");
      break;
    case "underReview":
      tone = "pending";
      icon = <ShieldAlert className="h-5 w-5" aria-hidden="true" />;
      title = t("depositUnderReviewTitle");
      body = card.message || t("depositUnderReviewMessage");
      break;
    case "rejected":
      tone = "danger";
      icon = <XCircle className="h-5 w-5" aria-hidden="true" />;
      title = t("depositRejectedTitle");
      body = [card.message, card.hint ? t(card.hint.key, card.hint.values) : null]
        .filter(Boolean)
        .join(" ") || t("depositTryAgain");
      action = card.retryLabel ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl bg-rose-500 px-3 py-2 text-[11px] font-black text-white"
        >
          {card.retryLabel === "tryAgain" ? t("depositTryAgainButton") : t("depositFixAndResubmit")}
        </button>
      ) : null;
      break;
    default:
      break;
  }

  return (
    <div role="status" aria-live="polite" className={cn("space-y-2 rounded-3xl border p-4", TONES[tone])}>
      <div className="flex items-start gap-2.5">
        <span className="mt-px shrink-0">{icon}</span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-black">{title}</p>
          {body ? <p className="text-xs leading-relaxed text-foreground/80">{body}</p> : null}
        </div>
      </div>
      {action ? <div className="flex justify-end">{action}</div> : null}
    </div>
  );
}

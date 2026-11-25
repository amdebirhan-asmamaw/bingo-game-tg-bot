"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Clock, Loader2, ShieldAlert, X, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/utils/money.util";
import { Link } from "@/i18n/navigation";
import type { DepositCard } from "../../hooks/use-deposit-flow";
import { PROVIDER_LABELS } from "../../wallet.types";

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
  onCancelAttempt,
  onRetry,
  onDismiss,
}: {
  card: DepositCard;
  onCheckAgain: () => void;
  onCancelAttempt?: () => void;
  onRetry: () => void;
  onDismiss?: () => void;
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
  const canDismiss = card.kind !== "verifying";

  const summaryProvider =
    card.kind === "verificationPending" ? card.attempt.provider : card.provider;
  const summaryAmount =
    card.kind === "verificationPending" ? card.attempt.amount : card.amount;
  const summaryRef =
    card.kind === "verificationPending" ? card.attempt.transactionRef : card.transactionRef;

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
        <div className="flex flex-wrap items-center justify-end gap-2">
          {onCancelAttempt ? (
            <button
              type="button"
              onClick={onCancelAttempt}
              className="rounded-xl border border-amber-500/40 bg-card/70 px-3 py-2 text-[11px] font-bold text-foreground"
            >
              {t("depositCancelAttempt")}
            </button>
          ) : null}
          <button
            type="button"
            disabled={secondsLeft > 0}
            onClick={onCheckAgain}
            className="rounded-xl bg-amber-500 px-3 py-2 text-[11px] font-black text-slate-950 disabled:opacity-50"
          >
            {secondsLeft > 0 ? `${t("depositCheckAgain")} (${secondsLeft})` : t("depositCheckAgain")}
          </button>
        </div>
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
      body =
        [card.message, card.hint ? t(card.hint.key, card.hint.values) : null]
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

  const hasSummary = Boolean(summaryProvider || summaryAmount || summaryRef);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("space-y-2.5 rounded-3xl border p-4", TONES[tone])}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-px shrink-0">{icon}</span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-black">{title}</p>
          {body ? <p className="text-xs leading-relaxed text-foreground/80">{body}</p> : null}
        </div>
        {canDismiss && onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t("dismiss")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-foreground/60 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {hasSummary ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl border border-current/15 bg-background/50 px-3 py-2 text-[11px]">
          {summaryProvider ? (
            <>
              <dt className="text-muted-foreground">{t("depositSelectedMethod")}</dt>
              <dd className="text-right font-black text-foreground">
                {PROVIDER_LABELS[summaryProvider]}
              </dd>
            </>
          ) : null}
          {summaryAmount ? (
            <>
              <dt className="text-muted-foreground">{t("depositAmount")}</dt>
              <dd className="text-right font-black tabular-nums text-foreground">
                {formatMoney(summaryAmount) ?? summaryAmount}
              </dd>
            </>
          ) : null}
          {summaryRef ? (
            <>
              <dt className="text-muted-foreground">{t("depositReceiptCode")}</dt>
              <dd className="truncate text-right font-mono font-bold text-foreground">
                {summaryRef}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}

      {action ? <div className="flex justify-end">{action}</div> : null}
    </div>
  );
}

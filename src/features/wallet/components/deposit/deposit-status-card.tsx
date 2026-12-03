"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Clock, Loader2, ShieldAlert, X, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import { Link } from "@/i18n/navigation";
import type { DepositCard } from "../../hooks/use-deposit-flow";
import { PROVIDER_LABELS, type PaymentProvider } from "../../wallet.types";

function useSecondsUntil(target: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (target === null) return;
    const syncTimer = setTimeout(() => setNow(Date.now()), 0);
    if (target <= Date.now()) {
      return () => clearTimeout(syncTimer);
    }
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= target) clearInterval(timer);
    }, 1000);
    return () => {
      clearTimeout(syncTimer);
      clearInterval(timer);
    };
  }, [target]);
  return target === null ? 0 : Math.max(0, Math.ceil((target - now) / 1000));
}

const TONES = {
  verifying: "border-purple-500/35 bg-purple-700/10 text-purple-800 dark:border-purple-400/35 dark:bg-purple-500/15 dark:text-purple-200",
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  danger: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
} as const;

function extractSummary(
  card: DepositCard,
): { provider?: PaymentProvider | null; amount?: string; transactionRef?: string } | null {
  switch (card.kind) {
    case "verificationPending":
      return {
        provider: card.attempt.provider,
        amount: card.attempt.amount,
        transactionRef: card.attempt.transactionRef,
      };
    case "submitted":
    case "approved":
    case "underReview":
    case "rejected":
      if (!card.provider && !card.amount && !card.transactionRef) return null;
      return {
        provider: card.provider,
        amount: card.amount,
        transactionRef: card.transactionRef,
      };
    default:
      return null;
  }
}

export function DepositStatusCard({
  card,
  isChecking = false,
  isCancelling = false,
  onCheckAgain,
  onCancelPending,
  onDismiss,
  onRetry,
}: {
  card: DepositCard;
  isChecking?: boolean;
  isCancelling?: boolean;
  onCheckAgain: () => void;
  onCancelPending?: () => void;
  onDismiss?: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations("walletFlow");
  const retryAt = card.kind === "verificationPending" ? card.retryAt : null;
  const secondsLeft = useSecondsUntil(retryAt);

  if (card.kind === "none") return null;

  let tone: keyof typeof TONES = "verifying";
  let icon = <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />;
  let title = t("depositVerifying");
  let body: string | null = null;
  let subHint: string | null = null;
  let action: ReactNode = null;
  const canDismiss =
    Boolean(onDismiss) &&
    (card.kind === "approved" ||
      card.kind === "rejected" ||
      card.kind === "submitted" ||
      card.kind === "underReview");

  switch (card.kind) {
    case "verificationPending":
      tone = "verifying";
      icon = isChecking ? (
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      ) : (
        <Clock className="h-5 w-5" aria-hidden="true" />
      );
      title = t("depositVerificationInProgressTitle");
      body =
        card.attempt.code === "VERIFICATION_UNAVAILABLE"
          ? t("depositVerificationTemporaryUnavailable")
          : card.attempt.message || t("depositVerificationInProgressMessage");
      action = (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {onCancelPending ? (
            <button
              type="button"
              disabled={isChecking || isCancelling}
              onClick={onCancelPending}
              className="flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-[11px] font-bold text-foreground disabled:opacity-50"
            >
              {isCancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              {isCancelling ? t("depositCancelling") : t("depositCancelAndEdit")}
            </button>
          ) : null}
          <button
            type="button"
            disabled={secondsLeft > 0 || isChecking || isCancelling}
            onClick={onCheckAgain}
            className="flex items-center gap-1 rounded-xl bg-purple-700 px-3 py-2 text-[11px] font-black text-white disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950"
          >
            {isChecking ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            {isChecking
              ? t("depositCheckingStatus")
              : secondsLeft > 0
                ? `${t("depositCheckAgain")} (${secondsLeft})`
                : t("depositCheckAgain")}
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
      if (card.retryLabel === "fix") {
        subHint = t("depositRejectedCanRetry");
      } else if (card.retryLabel === null && !card.hint) {
        subHint = t("depositAlreadyCreditedHint");
      }
      action = card.retryLabel ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl bg-rose-500 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:bg-rose-400"
        >
          {card.retryLabel === "tryAgain" ? t("depositTryAgainButton") : t("depositFixAndResubmit")}
        </button>
      ) : null;
      break;
    default:
      break;
  }

  const summary = extractSummary(card);
  const parsedAmount = summary?.amount ? Number(summary.amount) : NaN;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("space-y-3 rounded-3xl border p-4 shadow-sm transition-all", TONES[tone])}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-px shrink-0">{icon}</span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-black">{title}</p>
            {body ? <p className="text-xs leading-relaxed text-foreground/85">{body}</p> : null}
            {subHint ? <p className="text-[11px] text-foreground/65">{subHint}</p> : null}
          </div>
        </div>
        {canDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t("dismiss")}
            className="shrink-0 rounded-lg p-1 text-foreground/60 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {summary ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-2xl border border-current/15 bg-background/50 px-3 py-2 text-[11px]">
          {summary.provider ? (
            <>
              <dt className="text-foreground/65">{t("depositSelectedMethod")}</dt>
              <dd className="truncate text-right font-black text-foreground">
                {PROVIDER_LABELS[summary.provider]}
              </dd>
            </>
          ) : null}
          {summary.amount && Number.isFinite(parsedAmount) ? (
            <>
              <dt className="text-foreground/65">{t("depositAmount")}</dt>
              <dd className="text-right font-black tabular-nums text-foreground">
                {formatEtb(parsedAmount)}
              </dd>
            </>
          ) : null}
          {summary.transactionRef ? (
            <>
              <dt className="text-foreground/65">{t("depositReceiptCode")}</dt>
              <dd className="truncate text-right font-mono font-bold text-foreground">
                {summary.transactionRef}
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}

      {action ? <div className="flex justify-end">{action}</div> : null}
    </div>
  );
}

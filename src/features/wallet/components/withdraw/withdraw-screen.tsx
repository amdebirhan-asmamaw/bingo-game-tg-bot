"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, Clock, Eye, EyeOff, Loader2, Lock, ShieldCheck, X, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import { formatLimit, WITHDRAW_MAX, WITHDRAW_MIN } from "../../domain/wallet-limits";
import { useWithdrawFlow, type WithdrawCard } from "../../hooks/use-withdraw-flow";
import { useMyWithdrawalsQuery } from "../../wallet.queries";
import { PROVIDER_LABELS, WITHDRAWAL_PROVIDERS } from "../../wallet.types";
import {
  AmountInput,
  FieldError,
  ProviderChips,
  SectionTitle,
  walletCardClass,
  walletInputClass,
} from "../wallet-form-parts";
import { WalletGuestGate } from "../wallet-guest-gate";
import { WithdrawRequestsTable } from "./withdraw-requests-table";

// The set-password sheet is only needed by users without a password: load it on demand.
const SecurityPasswordModal = dynamic(
  () =>
    import("@/features/auth/components/security-password-modal").then((m) => m.SecurityPasswordModal),
  { ssr: false },
);

const PROVIDER_OPTIONS = WITHDRAWAL_PROVIDERS.map((key) => ({ key, label: PROVIDER_LABELS[key] }));

function BalanceStrip({ available, locked, total }: { available: number; locked: number; total: number }) {
  const t = useTranslations("walletFlow");
  const cells = [
    { label: t("walletAvailableBalance"), value: available, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: t("walletLockedBalance"), value: locked, tone: "text-amber-600 dark:text-amber-400" },
    { label: t("walletTotalBalance"), value: total, tone: "text-foreground" },
  ];
  return (
    <div className={cn(walletCardClass, "grid grid-cols-3 gap-2 p-3")}>
      {cells.map((cell) => (
        <div key={cell.label} className="min-w-0 text-center">
          <p className="truncate text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
            {cell.label}
          </p>
          <p className={cn("mt-0.5 truncate text-sm font-black tabular-nums", cell.tone)}>
            {cell.value.toLocaleString()}
          </p>
        </div>
      ))}
    </div>
  );
}

function WithdrawStatusCard({
  card,
  onDismiss,
}: {
  card: WithdrawCard;
  onDismiss: () => void;
}) {
  const t = useTranslations("walletFlow");
  if (card.kind === "none") return null;
  const config = {
    pending: {
      tone: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      icon: <Clock className="h-5 w-5" aria-hidden="true" />,
      title: t("withdrawPendingTitle"),
      body: t("withdrawPendingMessage"),
    },
    approved: {
      tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      icon: <CheckCircle2 className="h-5 w-5" aria-hidden="true" />,
      title: t("withdrawApprovedTitle"),
      body: t("withdrawApprovedMessage"),
    },
    rejected: {
      tone: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
      icon: <XCircle className="h-5 w-5" aria-hidden="true" />,
      title: t("withdrawRejectedTitle"),
      body: [t("withdrawRejectedMessage"), card.kind === "rejected" ? card.adminNote : null]
        .filter(Boolean)
        .join(" "),
    },
  }[card.kind];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex items-start justify-between gap-2.5 rounded-3xl border p-4", config.tone)}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-px shrink-0">{config.icon}</span>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-black">{config.title}</p>
          <p className="text-xs leading-relaxed text-foreground/80">{config.body}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("dismiss")}
        className="shrink-0 rounded-lg p-1 text-foreground/60 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ConfirmWithdrawDialog({ flow }: { flow: ReturnType<typeof useWithdrawFlow> }) {
  const t = useTranslations("walletFlow");
  const [showPassword, setShowPassword] = useState(false);
  if (!flow.confirmOpen) return null;

  return (
    // Not dismissible by tapping outside (matches mobile): only Cancel / Submit close it.
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-confirm-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
    >
      <form
        className="w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-5 shadow-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          void flow.confirm();
        }}
      >
        <div className="space-y-1">
          <h3 id="withdraw-confirm-title" className="text-base font-black text-foreground">
            {t("withdrawConfirmTitle")}
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("withdrawConfirmMessage")}</p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-2xl border border-border bg-surface-raised p-3 text-xs">
          <dt className="text-muted-foreground">{t("withdrawSelectProvider")}</dt>
          <dd className="text-right font-black text-foreground">
            {flow.provider ? PROVIDER_LABELS[flow.provider] : ""}
          </dd>
          <dt className="text-muted-foreground">
            {flow.provider === "CBE" ? t("withdrawReceiverAccount") : t("withdrawReceiverPhone")}
          </dt>
          <dd className="truncate text-right font-black tabular-nums text-foreground">{flow.receiver.trim()}</dd>
          <dt className="text-muted-foreground">{t("withdrawAmount")}</dt>
          <dd className="text-right font-black tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatEtb(Number(flow.amount))}
          </dd>
        </dl>

        <div>
          <label htmlFor="withdraw-password" className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Lock className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            {t("withdrawPasswordLabel")}
          </label>
          <div className="relative">
            <input
              id="withdraw-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              maxLength={72}
              autoFocus
              value={flow.password}
              onChange={(e) => flow.setPassword(e.target.value)}
              className={cn(walletInputClass, "pr-10")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-muted-foreground"
              aria-label={showPassword ? t("withdrawHidePassword") : t("withdrawShowPassword")}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <FieldError error={flow.passwordError} />
          {flow.submitError ? (
            <p role="alert" className="mt-1 text-[11px] font-semibold text-rose-500">
              {flow.submitError}
            </p>
          ) : null}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={flow.isSubmitting}
            onClick={flow.closeConfirm}
            className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-muted-foreground disabled:opacity-50"
          >
            {t("withdrawCancel")}
          </button>
          <button
            type="submit"
            disabled={flow.isSubmitting}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-black text-white disabled:opacity-60"
          >
            {flow.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {t("withdrawSubmit")}
          </button>
        </div>
      </form>
    </div>
  );
}

export function WithdrawScreen() {
  const t = useTranslations("walletFlow");
  const { user, isAuthenticated, isLoading: isAuthLoading, refetchUser } = useAuth();
  const withdrawalsQuery = useMyWithdrawalsQuery(1, 50);
  const flow = useWithdrawFlow(
    isAuthenticated && user ? user : null,
    withdrawalsQuery.data?.items,
  );
  const [isSetPasswordOpen, setIsSetPasswordOpen] = useState(false);
  const [reviewAfterPasswordSet, setReviewAfterPasswordSet] = useState(false);

  const openSetPasswordModal = (shouldReviewAfter: boolean) => {
    setReviewAfterPasswordSet(shouldReviewAfter);
    setIsSetPasswordOpen(true);
  };

  const header = <SubpageHeader title={t("withdrawScreenTitle")} fallbackHref="/wallet" />;

  if (isAuthLoading) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        <div className="h-40 animate-pulse rounded-3xl border border-border bg-card" aria-hidden="true" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        <WalletGuestGate />
      </div>
    );
  }

  const wallet = flow.wallet;
  const handleReview = (e: FormEvent) => {
    e.preventDefault();
    haptics.selection();
    if (!user.hasPassword) {
      toast.info(t("withdrawSetPasswordFirst"));
      openSetPasswordModal(true);
      return;
    }
    flow.review();
  };

  return (
    <div className="space-y-4 pb-24">
      {header}

      <BalanceStrip
        available={wallet?.balance ?? 0}
        locked={wallet?.lockedBalance ?? 0}
        total={wallet?.totalBalance ?? 0}
      />

      {!user.hasPassword ? (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-3xl border border-amber-500/40 bg-amber-500/10 p-4"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-black text-amber-900 dark:text-amber-200">
                {t("withdrawSetPasswordBannerTitle")}
              </p>
              <p className="text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-200/80">
                {t("withdrawSetPasswordBannerBody")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openSetPasswordModal(false);
            }}
            className="shrink-0 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-amber-400 active:scale-95"
          >
            {t("withdrawSetPasswordAction")}
          </button>
        </div>
      ) : null}

      <WithdrawStatusCard card={flow.card} onDismiss={flow.dismissCard} />

      <ProviderChips
        options={PROVIDER_OPTIONS}
        selected={flow.provider}
        onSelect={flow.selectProvider}
        title={t("withdrawChooseProviderFirst")}
        hint={t("withdrawChooseProviderHint")}
        selectedTitle={t("withdrawSelectedMethod")}
        changeLabel={t("withdrawChangeProvider")}
      />

      {flow.provider ? (
        <form onSubmit={handleReview} className={cn(walletCardClass, "space-y-4")}>
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-bold text-rose-600 dark:text-rose-400">
            {flow.provider === "TELEBIRR" ? t("withdrawTelebirrOnlyHint") : t("withdrawCbeOnlyHint")}
          </p>

          <AmountInput
            id="withdraw-amount"
            label={t("withdrawAmount")}
            value={flow.amount}
            max={WITHDRAW_MAX}
            onChange={flow.setAmount}
            error={flow.errors.amount}
            placeholder={`${formatLimit(WITHDRAW_MIN)} – ${formatLimit(WITHDRAW_MAX)}`}
            helper={t("withdrawAmountRangeHelper", {
              min: formatLimit(WITHDRAW_MIN),
              max: formatLimit(WITHDRAW_MAX),
            })}
          />

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="withdraw-receiver" className="text-xs font-bold text-foreground">
                {flow.provider === "TELEBIRR" ? t("withdrawReceiverPhone") : t("withdrawReceiverAccount")}
              </label>
              {flow.isOtherNumber && flow.ownPhone ? (
                <button
                  type="button"
                  onClick={flow.useOwnPhone}
                  className="text-[11px] font-black text-primary dark:text-gold"
                >
                  {t("withdrawUseMine")}
                </button>
              ) : null}
            </div>
            <input
              id="withdraw-receiver"
              inputMode="numeric"
              autoComplete="off"
              value={flow.receiver}
              onChange={(e) => flow.setReceiver(e.target.value.replace(/\s/g, ""))}
              placeholder={flow.provider === "TELEBIRR" ? "0912345678" : "1000123456789"}
              aria-invalid={Boolean(flow.errors.receiver)}
              className={cn(
                walletInputClass,
                "tabular-nums",
                flow.isOtherNumber && "border-rose-500/70 text-rose-600 dark:text-rose-400",
              )}
            />
            {flow.errors.receiver ? (
              <FieldError error={flow.errors.receiver} />
            ) : flow.isOtherNumber ? (
              <p className="mt-1 text-[11px] font-semibold text-rose-500">{t("withdrawOtherNumberWarning")}</p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={!flow.canReview}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-xs font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {t("withdrawSubmit")}
          </button>
        </form>
      ) : null}

      <div className={cn(walletCardClass, "space-y-3")}>
        <SectionTitle>{t("withdrawRequestsTitle")}</SectionTitle>
        {withdrawalsQuery.isLoading ? (
          <div className="h-24 animate-pulse rounded-2xl bg-surface-raised" aria-hidden="true" />
        ) : (
          <WithdrawRequestsTable items={withdrawalsQuery.data?.items ?? []} />
        )}
      </div>

      {flow.confirmOpen ? <ConfirmWithdrawDialog flow={flow} /> : null}

      {isSetPasswordOpen ? (
        <SecurityPasswordModal
          isOpen={isSetPasswordOpen}
          onClose={() => {
            setIsSetPasswordOpen(false);
            setReviewAfterPasswordSet(false);
          }}
          hasPassword={false}
          onPasswordSet={async () => {
            const shouldReview = reviewAfterPasswordSet;
            setReviewAfterPasswordSet(false);
            await refetchUser();
            if (shouldReview) {
              flow.review();
            }
          }}
        />
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef } from "react";
import { History, Loader2, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/use-auth";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { ErrorState } from "@/components/shared/error-state";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { supportsSmartDeposit, useDepositFlow } from "../../hooks/use-deposit-flow";
import { PROVIDER_LABELS, type PaymentProvider } from "../../wallet.types";
import { ProviderChips, SectionTitle, walletCardClass } from "../wallet-form-parts";
import { WalletGuestGate } from "../wallet-guest-gate";
import { DepositStatusCard } from "./deposit-status-card";
import {
  DepositGuide,
  DepositManualSection,
  DepositModeTabs,
  DepositSmartSection,
  SettlementAccountCard,
} from "./deposit-sections";

const DEFAULT_REFERENCE_LABEL_KEYS: Record<PaymentProvider, string> = {
  CBE: "depositFtNumber",
  TELEBIRR: "depositReceiptCode",
  AWASH: "depositReceiptId",
  BOA: "depositReceiptId",
};

function DepositSkeleton() {
  return (
    <div className="space-y-3 animate-pulse" aria-hidden="true">
      <div className="h-28 rounded-3xl border border-border bg-card" />
      <div className="h-40 rounded-3xl border border-border bg-card" />
    </div>
  );
}

export function DepositScreen() {
  const t = useTranslations("walletFlow");
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const flow = useDepositFlow(isAuthenticated ? (user?.id ?? null) : null);
  const { state, providerConfig, configQuery } = flow;
  const statusRef = useRef<HTMLDivElement | null>(null);
  const guideRef = useRef<HTMLDivElement | null>(null);
  const prevCardKindRef = useRef(state.card.kind);

  useEffect(() => {
    const prev = prevCardKindRef.current;
    prevCardKindRef.current = state.card.kind;
    if (state.card.kind !== "none" && state.card.kind !== prev) {
      statusRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [state.card.kind]);

  const providerOptions = useMemo(
    () => flow.providers.map((p) => ({ key: p.key, label: p.name || PROVIDER_LABELS[p.key] })),
    [flow.providers],
  );
  const providerLabel = state.provider
    ? providerConfig?.name || PROVIDER_LABELS[state.provider]
    : "";

  const header = (
    <SubpageHeader
      title={t("depositScreenTitle")}
      fallbackHref="/wallet"
      rightSlot={
        isAuthenticated ? (
          <Link
            href="/wallet/deposits"
            aria-label={t("depositHistoryTitle")}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card"
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : undefined
      }
    />
  );

  if (isAuthLoading) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        <DepositSkeleton />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        <WalletGuestGate />
      </div>
    );
  }

  const statusCard = (
    <div ref={statusRef}>
      <DepositStatusCard
        card={state.card}
        isChecking={flow.isChecking}
        isCancelling={flow.isCancelling}
        onCheckAgain={() => {
          haptics.selection();
          void flow.checkAgain();
        }}
        onCancelPending={() => {
          haptics.selection();
          void flow.cancelPendingAttempt();
        }}
        onDismiss={flow.dismissCard}
        onRetry={flow.retryFromCard}
      />
    </div>
  );

  if (configQuery.isLoading) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        <DepositSkeleton />
        {statusCard}
      </div>
    );
  }

  if (configQuery.isError || flow.providers.length === 0) {
    return (
      <div className="space-y-4 pb-24">
        {header}
        {statusCard}
        <ErrorState
          title={t("depositConfigUnavailableTitle")}
          description={t("depositConfigUnavailableMessage")}
          action={
            <button
              type="button"
              onClick={() => void configQuery.refetch()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              {t("retry")}
            </button>
          }
        />
      </div>
    );
  }

  const provider = state.provider;
  const showTabs = supportsSmartDeposit(provider);
  const busy = flow.isSubmitting;

  return (
    <div className="space-y-4 pb-24">
      {header}

      <ProviderChips
        options={providerOptions}
        selected={provider}
        onSelect={flow.selectProvider}
        title={t("depositChooseProviderFirst")}
        hint={t("depositChooseProviderHint")}
        selectedTitle={t("depositSelectedMethod")}
        changeLabel={t("depositChangeProvider")}
      />

      {provider && providerConfig ? (
        <>
          <SettlementAccountCard
            providerLabel={providerLabel}
            accounts={flow.settlementAccounts}
            onShowInstructions={() =>
              guideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          />

          <form
            className={cn(walletCardClass, "space-y-4")}
            onSubmit={(e) => {
              e.preventDefault();
              void flow.submit();
            }}
          >
            <SectionTitle>{t("depositStepSubmitDetails")}</SectionTitle>
            {showTabs ? <DepositModeTabs mode={state.mode} onChange={flow.setMode} /> : null}

            {state.mode === "smart" && showTabs ? (
              <DepositSmartSection
                providerLabel={providerLabel}
                text={state.smartText}
                onTextChange={flow.setSmartText}
                result={flow.smartResult}
                amount={state.amount}
                onAmountChange={flow.setAmount}
                amountError={flow.visibleErrors.amount}
                referenceError={flow.visibleErrors.reference}
                onUseRegular={flow.switchToManualFromSmart}
              />
            ) : (
              <DepositManualSection
                provider={provider}
                referenceLabel={
                  providerConfig.receiptCodeLabel || t(DEFAULT_REFERENCE_LABEL_KEYS[provider])
                }
                helpText={providerConfig.helpText}
                preserveCase={flow.isCbeManual}
                amount={state.amount}
                onAmountChange={flow.setAmount}
                reference={state.reference}
                onReferenceChange={flow.setReference}
                amountError={flow.visibleErrors.amount}
                referenceError={flow.visibleErrors.reference}
              />
            )}

            {state.duplicate?.own ? (
              <p
                role="status"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
              >
                {t("depositRefOwnSubmitted")}
              </p>
            ) : state.duplicate ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
              >
                {state.duplicate.code === "UNDER_REVIEW"
                  ? t("depositRefUnderReview")
                  : state.duplicate.credited
                    ? t("depositAlreadyCreditedHint")
                    : t("depositReceiptDuplicate")}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={!flow.canSubmit || busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-xs font-black text-white shadow-md transition hover:bg-purple-600 active:scale-[0.98] disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {busy
                  ? t("depositVerifying")
                  : state.mode === "smart" && showTabs
                    ? t("depositSmartConfirmSubmit")
                    : t("depositSubmit")}
              </span>
            </button>
          </form>

          {statusCard}

          <div ref={guideRef}>
            <DepositGuide provider={provider} guideVideoUrl={providerConfig.guideVideoUrl} />
          </div>
        </>
      ) : (
        statusCard
      )}
    </div>
  );
}

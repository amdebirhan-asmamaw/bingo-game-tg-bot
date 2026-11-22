"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth";
import {
  type PaymentProvider,
  type PendingDepositVerificationResponse,
  useCreateDepositMutation,
  useDepositConfigQuery,
  walletApi,
} from "@/features/wallet";
import { parseEthiopianSmsReceipt } from "@/features/wallet/smart-sms-parser";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { useRouter } from "@/i18n/navigation";

function isPendingVerification(
  value: unknown,
): value is PendingDepositVerificationResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as PendingDepositVerificationResponse).verificationStatus === "pending"
  );
}

export default function DepositPage() {
  const t = useTranslations();
  const router = useRouter();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data: depositConfig, isLoading: isConfigLoading } = useDepositConfigQuery();
  const createDepositMutation = useCreateDepositMutation();

  const enabledProviders = useMemo(() => {
    const list = (depositConfig?.providers ?? []).filter((p) => p.enabled !== false);
    if (list.length > 0) return list;
    return [
      {
        key: "TELEBIRR" as PaymentProvider,
        name: "Telebirr",
        receiptCodeLabel: "Transaction Reference / Receipt URL",
        helpText: "Transfer to our merchant account then paste your SMS or reference ID.",
        requiresAmount: true,
        settlementAccount:
          depositConfig?.telebirr?.accounts?.[0]?.settlementAccount || "See official Telebirr",
        receiverName: depositConfig?.telebirr?.receiverName || "Friends Bingo",
        enabled: true,
        approvalMode: "AUTO",
      },
      {
        key: "CBE" as PaymentProvider,
        name: "Commercial Bank of Ethiopia (CBE)",
        receiptCodeLabel: "CBE FT Reference",
        helpText: "Send to our CBE account and enter the FT reference code.",
        requiresAmount: true,
        settlementAccount: "1000234567890",
        receiverName: "Friends Bingo",
        enabled: true,
        approvalMode: "AUTO",
      },
    ];
  }, [depositConfig]);

  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("TELEBIRR");
  const [mode, setMode] = useState<"smart" | "manual">("smart");
  const [smsText, setSmsText] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualRef, setManualRef] = useState("");
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [pendingAttempt, setPendingAttempt] =
    useState<PendingDepositVerificationResponse | null>(null);
  const [isCheckingAttempt, setIsCheckingAttempt] = useState(false);

  const activeProviderConfig =
    enabledProviders.find((p) => p.key === selectedProvider) ?? enabledProviders[0];

  const parsedSms = useMemo(() => {
    if (!smsText.trim()) return null;
    return parseEthiopianSmsReceipt(smsText);
  }, [smsText]);

  const resolvedProvider: PaymentProvider =
    mode === "smart" && parsedSms?.provider && parsedSms.provider !== "UNKNOWN"
      ? parsedSms.provider
      : activeProviderConfig?.key ?? selectedProvider;

  const resolvedRef = (
    mode === "smart" ? parsedSms?.transactionId || "" : manualRef
  ).trim();
  const resolvedAmount =
    mode === "smart" && parsedSms?.amount ? String(parsedSms.amount) : manualAmount.trim();

  const effectiveDupWarning =
    !isAuthenticated || resolvedRef.length < 6 ? null : dupWarning;

  // Debounced duplicate ref check against server `/deposits/check-ref`
  useEffect(() => {
    if (!isAuthenticated || resolvedRef.length < 6) {
      return;
    }

    const timer = setTimeout(() => {
      void walletApi
        .checkDepositRef(resolvedProvider, resolvedRef)
        .then((res) => {
          if (res.code === "ALREADY_USED" || res.code === "UNDER_REVIEW") {
            setDupWarning(res.message || t("duplicateRefWarning"));
          } else {
            setDupWarning(null);
          }
        })
        .catch(() => {
          setDupWarning(null);
        });
    }, 450);

    return () => clearTimeout(timer);
  }, [isAuthenticated, resolvedProvider, resolvedRef, t]);

  const handleManualAttemptCheck = React.useCallback(
    async (attemptId: string) => {
      setIsCheckingAttempt(true);
      try {
        const res = await walletApi.checkVerificationAttempt(attemptId);
        if (isPendingVerification(res)) {
          setPendingAttempt(res);
        } else {
          setPendingAttempt(null);
          haptics.notification("success");
          const okMsg =
            (res as { message?: string })?.message ||
            "Deposit verified and credited to your wallet!";
          toast.success(okMsg);
          router.push("/wallet");
        }
      } catch (err) {
        setPendingAttempt(null);
        const errMsg = err instanceof Error ? err.message : "Verification check failed";
        toast.error(errMsg);
      } finally {
        setIsCheckingAttempt(false);
      }
    },
    [router],
  );

  // Poll active verification attempt automatically when pending
  useEffect(() => {
    if (!pendingAttempt?.attemptId) return;

    const delayMs = Math.max(3, pendingAttempt.retryAfterSeconds || 4) * 1000;
    const timer = setTimeout(() => {
      void handleManualAttemptCheck(pendingAttempt.attemptId);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [pendingAttempt, handleManualAttemptCheck]);

  const handleCopyAccount = (value: string) => {
    haptics.selection();
    void navigator.clipboard.writeText(value);
    const copiedMsg = "Account number copied";
    toast.success(copiedMsg);
  };

  const handlePasteSms = async () => {
    haptics.selection();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSmsText(text);
        const pastedMsg = "Receipt SMS pasted";
        toast.success(pastedMsg);
      }
    } catch {
      const manualPasteMsg = "Long press the box and paste your bank SMS.";
      toast.info(manualPasteMsg);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    haptics.selection();

    if (!isAuthenticated) {
      openAuthModal();
      return;
    }

    if (resolvedRef.length < 6) {
      const refErrMsg = "Enter a valid transaction reference or receipt URL.";
      toast.error(refErrMsg);
      return;
    }

    const numericAmount = Number(resolvedAmount);
    if (!resolvedAmount || Number.isNaN(numericAmount) || numericAmount < 10) {
      const amtErrMsg = "Minimum deposit amount is 10 ETB.";
      toast.error(amtErrMsg);
      return;
    }

    if (effectiveDupWarning) {
      toast.error(effectiveDupWarning);
      return;
    }

    try {
      const res = await createDepositMutation.mutateAsync({
        provider: resolvedProvider,
        amount: resolvedAmount,
        transactionRef: resolvedRef,
        receiptParseStatus:
          resolvedProvider === "TELEBIRR" ? "unavailable" : undefined,
      });

      if (isPendingVerification(res)) {
        setPendingAttempt(res);
        haptics.impact("medium");
        return;
      }

      haptics.notification("success");
      const okMsg =
        (res as { message?: string })?.message ||
        "Deposit submitted! Balance will update shortly.";
      toast.success(okMsg);
      router.push("/wallet");
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Deposit verification failed";
      toast.error(errMsg);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("deposit")}
        subtitle="Instant Telebirr, CBE & bank verification"
        fallbackHref="/wallet"
      />

      {/* Active Merchant Accounts from `/deposits/config` */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            1. Select Channel & Transfer
          </span>
          {isConfigLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {enabledProviders.map((prov) => (
            <button
              key={prov.key}
              type="button"
              onClick={() => {
                haptics.selection();
                setSelectedProvider(prov.key);
              }}
              className={`rounded-2xl border p-3 text-left transition-all ${
                (activeProviderConfig?.key ?? selectedProvider) === prov.key
                  ? "border-amber-500/60 bg-amber-500/10 ring-1 ring-amber-500/30"
                  : "border-border bg-surface-raised"
              }`}
            >
              <p className="truncate text-xs font-black text-foreground">{prov.name}</p>
              <p className="mt-0.5 text-[10px] font-bold text-muted-foreground">
                {prov.approvalMode === "AUTO" ? "⚡ Auto Verify" : "Review"}
              </p>
            </button>
          ))}
        </div>

        {activeProviderConfig && (
          <div className="rounded-2xl border border-border bg-surface-raised p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-muted-foreground">
                  Official Merchant Account
                </p>
                <p className="truncate text-sm font-black text-foreground tabular-nums">
                  {activeProviderConfig.settlementAccount}
                </p>
                <p className="truncate text-[11px] font-semibold text-primary dark:text-gold">
                  {activeProviderConfig.receiverName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyAccount(activeProviderConfig.settlementAccount)}
                className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px] font-bold text-foreground hover:border-amber-500/40"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
            </div>
            {activeProviderConfig.helpText && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {activeProviderConfig.helpText}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Mode Tabs + Receipt Submission */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3.5"
      >
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-surface-raised p-1 border border-border">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setMode("smart");
            }}
            className={`rounded-xl py-2 text-xs font-black transition-all ${
              mode === "smart"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            ⚡ Smart SMS Paste
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setMode("manual");
            }}
            className={`rounded-xl py-2 text-xs font-black transition-all ${
              mode === "manual"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            Manual Reference
          </button>
        </div>

        {mode === "smart" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                Paste Bank Confirmation SMS
              </label>
              <button
                type="button"
                onClick={() => void handlePasteSms()}
                className="flex items-center gap-1 rounded-lg border border-border bg-surface-raised px-2 py-1 text-[10px] font-bold text-primary dark:text-gold"
              >
                <ClipboardPaste className="h-3 w-3" />
                <span>Paste</span>
              </button>
            </div>

            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => setSmsText(e.target.value)}
              placeholder="Paste Telebirr or CBE SMS here..."
              className="w-full rounded-2xl border border-border bg-surface-raised p-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-amber-500 focus:outline-none"
            />

            {parsedSms && (
              <div className="rounded-2xl border border-border bg-surface-raised p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Detected Provider:</span>
                  <span className="font-black text-foreground">{resolvedProvider}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reference ID:</span>
                  <span className="font-black text-foreground tabular-nums">
                    {parsedSms.transactionId || "Not detected yet"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-black text-emerald-500 tabular-nums">
                    {parsedSms.amount ? `${parsedSms.amount} ${CURRENCY}` : "Enter below"}
                  </span>
                </div>
              </div>
            )}

            {!parsedSms?.amount && (
              <div>
                <label className="text-xs font-bold text-foreground">
                  Amount ({CURRENCY})
                </label>
                <input
                  type="number"
                  min="10"
                  step="0.01"
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  placeholder="e.g. 100"
                  className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground focus:border-amber-500 focus:outline-none tabular-nums"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-foreground">
                {activeProviderConfig?.receiptCodeLabel || "Transaction Reference / URL"}
              </label>
              <input
                type="text"
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                placeholder="FT26152ZN0XY or CC345ABC12"
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground focus:border-amber-500 focus:outline-none tabular-nums"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-foreground">
                Deposit Amount ({CURRENCY})
              </label>
              <input
                type="number"
                min="10"
                step="0.01"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                placeholder="100"
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground focus:border-amber-500 focus:outline-none tabular-nums"
                required
              />
            </div>
          </div>
        )}

        {effectiveDupWarning && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs font-bold text-rose-500">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{effectiveDupWarning}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={createDepositMutation.isPending || Boolean(effectiveDupWarning)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3.5 text-xs font-black text-slate-950 shadow-md transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
        >
          {createDepositMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>VERIFYING RECEIPT...</span>
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              <span>SUBMIT & VERIFY DEPOSIT</span>
            </>
          )}
        </button>
      </form>

      {/* Pending Verification Polling Dialog */}
      {pendingAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <div>
              <h3 className="text-base font-black text-foreground">{t("verifyingReceipt")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{pendingAttempt.message}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface-raised p-3 text-xs space-y-1 text-left">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Provider:</span>
                <span className="font-bold">{pendingAttempt.provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Reference:</span>
                <span className="font-bold tabular-nums">{pendingAttempt.transactionRef}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount:</span>
                <span className="font-black text-emerald-500 tabular-nums">
                  {pendingAttempt.amount} {CURRENCY}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleManualAttemptCheck(pendingAttempt.attemptId)}
                disabled={isCheckingAttempt}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-slate-950"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingAttempt ? "animate-spin" : ""}`} />
                <span>Check Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingAttempt(null);
                  const bgMsg = "Verification continues in the background.";
                  toast.info(bgMsg);
                  router.push("/wallet/deposits");
                }}
                className="flex-1 rounded-xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground"
              >
                View History
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-[11px] text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
        <span>
          Minimum deposit is 10 ETB. Duplicate transaction references are blocked automatically.
        </span>
      </div>
    </div>
  );
}

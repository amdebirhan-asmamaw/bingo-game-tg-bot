"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth, SecurityPasswordModal } from "@/features/auth";
import { useCreateWithdrawalMutation, useWalletQuery } from "@/features/wallet";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { useRouter } from "@/i18n/navigation";

export default function WithdrawPage() {
  const t = useTranslations();
  const router = useRouter();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();
  const createWithdrawalMutation = useCreateWithdrawalMutation();

  const [provider, setProvider] = useState<"TELEBIRR" | "CBE">("TELEBIRR");
  const [amount, setAmount] = useState("");
  const [receiverTarget, setReceiverTarget] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isSetPwModalOpen, setIsSetPwModalOpen] = useState(false);

  const availableBalance = Number(wallet?.balance ?? 0);

  const validateForm = (): boolean => {
    if (!isAuthenticated) {
      openAuthModal();
      return false;
    }

    const numericAmount = Number(amount);
    if (!amount || Number.isNaN(numericAmount) || numericAmount < 50) {
      const minMsg = "Minimum withdrawal is 50 ETB.";
      toast.error(minMsg);
      return false;
    }

    if (numericAmount > availableBalance) {
      const balMsg = "Withdrawal amount exceeds available cash balance.";
      toast.error(balMsg);
      return false;
    }

    const trimmedTarget = receiverTarget.trim();
    if (provider === "TELEBIRR" && !/^\d{10,15}$/.test(trimmedTarget)) {
      const phoneMsg = "Enter a valid 10 to 15 digit Telebirr phone number (e.g. 0912345678).";
      toast.error(phoneMsg);
      return false;
    }

    if (provider === "CBE" && trimmedTarget.length < 6) {
      const acctMsg = "Enter a valid CBE account number.";
      toast.error(acctMsg);
      return false;
    }

    if (password.length < 6) {
      const pwMsg = "Enter your account password (minimum 6 characters) to authorize payout.";
      toast.error(pwMsg);
      return false;
    }

    return true;
  };

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    haptics.selection();
    if (!validateForm()) return;
    setIsConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    setIsConfirmOpen(false);
    try {
      const trimmedTarget = receiverTarget.trim();
      const res = await createWithdrawalMutation.mutateAsync({
        provider,
        amount: amount.trim(),
        password,
        ...(provider === "TELEBIRR"
          ? { receiverPhone: trimmedTarget }
          : { receiverAccount: trimmedTarget }),
      });
      haptics.notification("success");
      const okMsg = res?.id
        ? "Withdrawal request submitted! Funds reserved for payout."
        : "Withdrawal request submitted.";
      toast.success(okMsg);
      setPassword("");
      router.push("/wallet/withdrawals");
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Failed to submit withdrawal request";
      toast.error(errMsg);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("withdraw")}
        subtitle="Password-verified 24/7 payouts"
        fallbackHref="/wallet"
      />

      {/* Balance Callout */}
      <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Available Cash Balance
          </span>
          <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {availableBalance.toLocaleString()} {CURRENCY}
          </p>
        </div>
        {user && !user.hasPassword && (
          <button
            type="button"
            onClick={() => setIsSetPwModalOpen(true)}
            className="rounded-xl bg-amber-500/15 px-3 py-1.5 text-[11px] font-black text-amber-600 dark:text-amber-300 border border-amber-500/30"
          >
            Set Password First
          </button>
        )}
      </div>

      <form onSubmit={handleOpenConfirm} className="space-y-3">
        <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3.5">
          {/* Provider Selector */}
          <div>
            <label className="text-xs font-bold text-foreground">Payout Channel</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["TELEBIRR", "CBE"] as const).map((chan) => (
                <button
                  key={chan}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setProvider(chan);
                  }}
                  className={`rounded-2xl border py-2.5 text-xs font-black transition-all ${
                    provider === chan
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-border bg-surface-raised text-muted-foreground"
                  }`}
                >
                  {chan === "TELEBIRR" ? "Telebirr" : "CBE Account"}
                </button>
              ))}
            </div>
          </div>

          {/* Amount */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                Amount ({CURRENCY})
              </label>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setAmount(String(availableBalance));
                }}
                className="text-[11px] font-bold text-primary dark:text-gold"
              >
                Max ({availableBalance.toLocaleString()})
              </button>
            </div>
            <input
              type="number"
              min="50"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Minimum 50 ETB"
              className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground focus:border-amber-500 focus:outline-none tabular-nums"
              required
            />
          </div>

          {/* Receiver Phone or Account */}
          <div>
            <label className="text-xs font-bold text-foreground">
              {provider === "TELEBIRR" ? "Telebirr Phone Number" : "CBE Account Number"}
            </label>
            <input
              type="text"
              value={receiverTarget}
              onChange={(e) => setReceiverTarget(e.target.value)}
              placeholder={provider === "TELEBIRR" ? "0912345678" : "1000123456789"}
              className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground focus:border-amber-500 focus:outline-none tabular-nums"
              required
            />
          </div>

          {/* Password Authorization */}
          <div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Lock className="h-3.5 w-3.5 text-amber-500" />
                <span>{t("withdrawalPassword")}</span>
              </label>
            </div>
            <div className="relative mt-1">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your account password"
                className="w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 pr-10 text-sm text-foreground focus:border-amber-500 focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-raised p-3 text-xs space-y-1">
            <div className="flex justify-between text-muted-foreground">
              <span>Service Fee:</span>
              <span className="font-bold text-emerald-500">FREE (0 {CURRENCY})</span>
            </div>
            <div className="flex justify-between font-black text-foreground">
              <span>Net Payout:</span>
              <span className="tabular-nums">
                {amount ? Number(amount).toLocaleString() : "0"} {CURRENCY}
              </span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={createWithdrawalMutation.isPending || availableBalance < 50}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-xs font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>
            {createWithdrawalMutation.isPending ? "SUBMITTING..." : "REVIEW WITHDRAWAL"}
          </span>
        </button>
      </form>

      {/* Final Confirmation Sheet */}
      {isConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-foreground">Confirm Withdrawal</h3>
            <div className="rounded-2xl border border-border bg-surface-raised p-3.5 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Method:</span>
                <span className="font-black text-foreground">{provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Destination:</span>
                <span className="font-black text-foreground tabular-nums">
                  {receiverTarget.trim()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount:</span>
                <span className="font-black text-emerald-500 tabular-nums">
                  {Number(amount).toLocaleString()} {CURRENCY}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsConfirmOpen(false)}
                className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-muted-foreground"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSubmit()}
                className="flex-1 rounded-2xl bg-emerald-600 py-3 text-xs font-black text-white hover:bg-emerald-500"
              >
                {t("confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      <SecurityPasswordModal
        isOpen={isSetPwModalOpen}
        onClose={() => setIsSetPwModalOpen(false)}
        hasPassword={user?.hasPassword ?? false}
      />
    </div>
  );
}

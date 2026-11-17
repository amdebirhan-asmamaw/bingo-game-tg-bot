"use client";

import React, { useState } from "react";
import { useWalletQuery, useCreateWithdrawalMutation, PaymentProvider } from "@/features/wallet";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { CURRENCY } from "@/lib/utils/money.util";

export default function WithdrawPage() {
  const router = useRouter();
  const { data: wallet } = useWalletQuery();
  const createWithdrawalMutation = useCreateWithdrawalMutation();

  useTelegramBackButton(() => {
    router.replace("/wallet");
  }, true);

  const availableBalance = wallet?.balance ?? 0;

  const [provider, setProvider] = useState<PaymentProvider>("TELEBIRR");
  const [amount, setAmount] = useState("");
  const [accountNumber, setAccountNumber] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("fb_saved_payout_account") || "";
  });
  const [accountHolder, setAccountHolder] = useState("");

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amount);

    if (!amt || amt < 50) {
      const minMsg = "Minimum withdrawal is 50 ETB";
      toast.error(minMsg);
      return;
    }
    if (amt > availableBalance) {
      const balanceMsg = "Withdrawal amount exceeds available balance";
      toast.error(balanceMsg);
      return;
    }
    if (!accountNumber || accountNumber.trim().length < 9) {
      const accMsg = "Please enter a valid account or phone number";
      toast.error(accMsg);
      return;
    }

    try {
      localStorage.setItem("fb_saved_payout_account", accountNumber.trim());
      const res = await createWithdrawalMutation.mutateAsync({
        amount: amt,
        provider,
        accountNumber: accountNumber.trim(),
        accountHolderName: accountHolder.trim() || undefined,
      });

      haptics.notification("success");
      const successMsg = res?.message || "Withdrawal request submitted! Processing shortly.";
      toast.success(successMsg);
      router.push("/wallet");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to submit withdrawal";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div>
        <h2 className="text-xl font-black text-foreground">Withdraw Winnings</h2>
        <p className="text-xs text-muted-foreground">Fast payout to Telebirr or CBE Bank</p>
      </div>

      {/* Available Balance Card */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-colors">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Available to Withdraw
        </span>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {availableBalance.toLocaleString()}
          </span>
          <span className="text-xs font-bold text-muted-foreground">{CURRENCY}</span>
        </div>
      </div>

      {/* Withdrawal Form */}
      <form onSubmit={handleWithdrawSubmit} className="space-y-3">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-sm">
          {/* Provider Selector */}
          <div>
            <label className="text-xs font-bold text-foreground">Payout Method</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setProvider("TELEBIRR");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition ${
                  provider === "TELEBIRR"
                    ? "border-purple-600 bg-purple-600/10 text-purple-900 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-400 ring-2 ring-purple-500/20 font-black"
                    : "border-border bg-surface-raised text-foreground"
                }`}
              >
                <span>📱</span>
                <span>Telebirr</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setProvider("CBE");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition ${
                  provider === "CBE"
                    ? "border-purple-600 bg-purple-600/10 text-purple-900 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-400 ring-2 ring-purple-500/20 font-black"
                    : "border-border bg-surface-raised text-foreground"
                }`}
              >
                <span>🏦</span>
                <span>CBE Account</span>
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">Amount ({CURRENCY})</label>
              <button
                type="button"
                onClick={() => setAmount(String(availableBalance))}
                className="text-[11px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
              >
                Max ({availableBalance.toLocaleString()})
              </button>
            </div>
            <input
              type="number"
              min="50"
              placeholder="e.g. 500"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              required
            />
          </div>

          {/* Account Number */}
          <div>
            <label className="text-xs font-bold text-foreground">
              {provider === "TELEBIRR" ? "Telebirr Phone Number" : "CBE Bank Account Number"}
            </label>
            <input
              type="text"
              placeholder={provider === "TELEBIRR" ? "0912345678" : "1000123456789"}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              required
            />
          </div>

          {/* Account Holder Name */}
          <div>
            <label className="text-xs font-bold text-foreground">Account Holder Full Name</label>
            <input
              type="text"
              placeholder="Abebe Kebede"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
            />
          </div>

          {/* Fee & Net Summary */}
          <div className="rounded-xl bg-surface-raised border border-border p-3 text-xs space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Transfer Fee:</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">FREE (0 ETB)</span>
            </div>
            <div className="flex items-center justify-between text-foreground font-bold">
              <span>Net Payout:</span>
              <span className="text-foreground font-black">
                {amount ? parseFloat(amount).toLocaleString() : "0"} {CURRENCY}
              </span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={createWithdrawalMutation.isPending || availableBalance < 50}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
        >
          {createWithdrawalMutation.isPending ? "PROCESSING..." : "REQUEST WITHDRAWAL"}
        </button>
      </form>
    </div>
  );
}

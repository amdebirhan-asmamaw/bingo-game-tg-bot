"use client";

import React, { useState, useEffect } from "react";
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
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");

  // Restore saved payout account
  useEffect(() => {
    const saved = localStorage.getItem("fb_saved_payout_account");
    if (saved) {
      setAccountNumber(saved);
    }
  }, []);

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
        <h2 className="text-xl font-black text-white">Withdraw Winnings</h2>
        <p className="text-xs text-slate-400">Fast payout to Telebirr or CBE Bank</p>
      </div>

      {/* Available Balance Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Available to Withdraw
        </span>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-emerald-400">
            {availableBalance.toLocaleString()}
          </span>
          <span className="text-xs font-bold text-slate-400">{CURRENCY}</span>
        </div>
      </div>

      {/* Withdrawal Form */}
      <form onSubmit={handleWithdrawSubmit} className="space-y-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
          {/* Provider Selector */}
          <div>
            <label className="text-xs font-bold text-slate-300">Payout Method</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setProvider("TELEBIRR");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition ${
                  provider === "TELEBIRR"
                    ? "border-blue-500 bg-blue-600/20 text-blue-400 ring-2 ring-blue-500/20"
                    : "border-slate-800 bg-slate-800/40 text-slate-300"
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
                    ? "border-blue-500 bg-blue-600/20 text-blue-400 ring-2 ring-blue-500/20"
                    : "border-slate-800 bg-slate-800/40 text-slate-300"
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
              <label className="text-xs font-bold text-slate-300">Amount ({CURRENCY})</label>
              <button
                type="button"
                onClick={() => setAmount(String(availableBalance))}
                className="text-[11px] font-bold text-blue-400 hover:text-blue-300"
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
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          {/* Account Number */}
          <div>
            <label className="text-xs font-bold text-slate-300">
              {provider === "TELEBIRR" ? "Telebirr Phone Number" : "CBE Bank Account Number"}
            </label>
            <input
              type="text"
              placeholder={provider === "TELEBIRR" ? "0912345678" : "1000123456789"}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          {/* Account Holder Name */}
          <div>
            <label className="text-xs font-bold text-slate-300">Account Holder Full Name</label>
            <input
              type="text"
              placeholder="Abebe Kebede"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Fee & Net Summary */}
          <div className="rounded-xl bg-slate-950/60 p-3 text-xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>Transfer Fee:</span>
              <span className="text-emerald-400 font-bold">FREE (0 ETB)</span>
            </div>
            <div className="flex items-center justify-between text-slate-200 font-bold">
              <span>Net Payout:</span>
              <span className="text-white font-black">
                {amount ? parseFloat(amount).toLocaleString() : "0"} {CURRENCY}
              </span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={createWithdrawalMutation.isPending || availableBalance < 50}
          className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-600/30 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
        >
          {createWithdrawalMutation.isPending ? "PROCESSING..." : "REQUEST WITHDRAWAL"}
        </button>
      </form>
    </div>
  );
}

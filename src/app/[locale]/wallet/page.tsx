"use client";

import React, { useState } from "react";
import {
  useWalletQuery,
  useTransactionsQuery,
  useCreateDepositMutation,
  useCreateWithdrawalMutation,
  PaymentProvider,
} from "@/features/wallet";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

const PROVIDERS: Array<{
  id: PaymentProvider;
  name: string;
  account: string;
  holder: string;
  color: string;
  logo: string;
}> = [
  {
    id: "TELEBIRR",
    name: "Telebirr",
    account: "0912345678",
    holder: "Friends Bingo",
    color: "bg-amber-500/10 border-amber-500/40 text-amber-400",
    logo: "📱",
  },
  {
    id: "CBE",
    name: "CBE Birr / CBE Mobile",
    account: "1000123456789",
    holder: "Friends Bingo PLC",
    color: "bg-purple-500/10 border-purple-500/40 text-purple-400",
    logo: "🏦",
  },
  {
    id: "AWASH",
    name: "Awash Bank",
    account: "014201234567800",
    holder: "Friends Bingo PLC",
    color: "bg-blue-500/10 border-blue-500/40 text-blue-400",
    logo: "💳",
  },
  {
    id: "BOA",
    name: "Bank of Abyssinia",
    account: "84729103",
    holder: "Friends Bingo PLC",
    color: "bg-emerald-500/10 border-emerald-500/40 text-emerald-400",
    logo: "🏛️",
  },
];

export default function WalletPage() {
  const t = useTranslations();
  const { data: wallet } = useWalletQuery();
  const { data: transactions = [] } = useTransactionsQuery();

  const [activeTab, setActiveTab] = useState<"deposit" | "withdraw" | "history">("deposit");
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("TELEBIRR");

  // Form states
  const [depositAmount, setDepositAmount] = useState("");
  const [depositRef, setDepositRef] = useState("");

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawAccount, setWithdrawAccount] = useState("");
  const [withdrawName, setWithdrawName] = useState("");

  const createDepositMutation = useCreateDepositMutation();
  const createWithdrawalMutation = useCreateWithdrawalMutation();

  const currentProviderConfig = PROVIDERS.find((p) => p.id === selectedProvider)!;

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositAmount || !depositRef) {
      const missingDepositFields = "Please enter the amount and transaction reference number";
      toast.error(missingDepositFields);
      return;
    }

    haptics.impact("medium");

    try {
      await createDepositMutation.mutateAsync({
        provider: selectedProvider,
        amount: Number(depositAmount),
        transactionReference: depositRef.trim(),
      });
      const depositSubmittedMsg = "Deposit submitted! Verification in progress.";
      toast.success(depositSubmittedMsg);
      setDepositAmount("");
      setDepositRef("");
      setActiveTab("history");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to submit deposit";
      toast.error(msg);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawAmount || !withdrawAccount || !withdrawName) {
      const missingWithdrawFields = "Please fill in all withdrawal details";
      toast.error(missingWithdrawFields);
      return;
    }

    haptics.impact("medium");

    try {
      await createWithdrawalMutation.mutateAsync({
        provider: selectedProvider,
        amount: Number(withdrawAmount),
        accountNumber: withdrawAccount.trim(),
        accountName: withdrawName.trim(),
      });
      const withdrawalCreatedMsg = "Withdrawal request created successfully!";
      toast.success(withdrawalCreatedMsg);
      setWithdrawAmount("");
      setWithdrawAccount("");
      setWithdrawName("");
      setActiveTab("history");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to submit withdrawal";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-4">
      {/* Wallet Balance Hero */}
      <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 p-5 shadow-2xl backdrop-blur-xl">
        <span className="text-xs font-semibold text-slate-400">{t("balance")}</span>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-3xl font-black text-white">
            {(wallet?.balance ?? 0).toLocaleString()}
          </span>
          <span className="text-sm font-bold text-amber-400">ETB</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex rounded-2xl bg-slate-900 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("deposit");
          }}
          className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
            activeTab === "deposit"
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
              : "text-slate-400 hover:text-white"
          }`}
        >
          {t("deposit")}
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("withdraw");
          }}
          className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
            activeTab === "withdraw"
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
              : "text-slate-400 hover:text-white"
          }`}
        >
          {t("withdraw")}
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("history");
          }}
          className={`flex-1 rounded-xl py-2 text-xs font-bold transition ${
            activeTab === "history"
              ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
              : "text-slate-400 hover:text-white"
          }`}
        >
          {t("transactions")}
        </button>
      </div>

      {/* Tab 1: Deposit */}
      {activeTab === "deposit" && (
        <div className="space-y-4">
          {/* Provider Selection */}
          <div className="grid grid-cols-2 gap-2">
            {PROVIDERS.map((p) => {
              const isSelected = selectedProvider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setSelectedProvider(p.id);
                  }}
                  className={`flex items-center gap-2 rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? "border-blue-500 bg-blue-600/10 ring-2 ring-blue-500/30"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <span className="text-xl">{p.logo}</span>
                  <div>
                    <p className="text-xs font-bold text-white leading-tight">{p.name}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Payment Account Details */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Transfer Instructions
            </h4>
            <div className="space-y-1.5 text-xs text-slate-300">
              <p>
                Bank: <strong className="text-white">{currentProviderConfig.name}</strong>
              </p>
              <p>
                Account Name:{" "}
                <strong className="text-white">{currentProviderConfig.holder}</strong>
              </p>
              <p>
                Account Number:{" "}
                <strong className="text-amber-400 font-mono tracking-wider">
                  {currentProviderConfig.account}
                </strong>
              </p>
            </div>
          </div>

          {/* Deposit Form */}
          <form onSubmit={handleDepositSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-medium text-slate-300">Amount (ETB)</label>
              <input
                type="number"
                placeholder="e.g. 50, 100, 500"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-300">
                Transaction Reference / Confirmation Code
              </label>
              <input
                type="text"
                placeholder="e.g. FT2601249821"
                value={depositRef}
                onChange={(e) => setDepositRef(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <button
              type="submit"
              disabled={createDepositMutation.isPending}
              className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-500 active:scale-95"
            >
              {createDepositMutation.isPending ? "Submitting..." : "Submit Deposit"}
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Withdraw */}
      {activeTab === "withdraw" && (
        <form onSubmit={handleWithdrawSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-medium text-slate-300">Payout Method</label>
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value as PaymentProvider)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-300">Amount (ETB)</label>
            <input
              type="number"
              placeholder="e.g. 200"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-300">
              Account / Phone Number
            </label>
            <input
              type="text"
              placeholder="Your bank account or Telebirr phone"
              value={withdrawAccount}
              onChange={(e) => setWithdrawAccount(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-300">Account Holder Name</label>
            <input
              type="text"
              placeholder="Full name as on account"
              value={withdrawName}
              onChange={(e) => setWithdrawName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              required
            />
          </div>
          <button
            type="submit"
            disabled={createWithdrawalMutation.isPending}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 active:scale-95"
          >
            {createWithdrawalMutation.isPending ? "Processing..." : "Request Withdrawal"}
          </button>
        </form>
      )}

      {/* Tab 3: Transactions History */}
      {activeTab === "history" && (
        <div className="space-y-2">
          {transactions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No transactions yet
            </div>
          ) : (
            transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3.5 backdrop-blur-md"
              >
                <div>
                  <p className="text-xs font-bold text-white">{tx.type}</p>
                  <p className="text-[10px] text-slate-400">
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-black ${
                      tx.amount > 0 ? "text-emerald-400" : "text-slate-300"
                    }`}
                  >
                    {tx.amount > 0 ? `+${tx.amount}` : tx.amount} ETB
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

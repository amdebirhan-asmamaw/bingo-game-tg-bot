"use client";

import React, { useState } from "react";
import { useCreateDepositMutation, PaymentProvider } from "@/features/wallet";
import { parseEthiopianSmsReceipt } from "@/features/wallet/smart-sms-parser";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton, getTelegramWebApp } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { CURRENCY } from "@/lib/utils/money.util";

const MERCHANTS: Array<{
  id: PaymentProvider;
  name: string;
  account: string;
  holder: string;
  icon: string;
  guide: string[];
}> = [
  {
    id: "TELEBIRR",
    name: "Telebirr",
    account: "0912345678",
    holder: "Friends Bingo",
    icon: "📱",
    guide: [
      "Open your Telebirr app or dial *127#",
      "Select 'Send Money' to 0912345678 (Friends Bingo)",
      "Copy the SMS confirmation receipt received from Telebirr",
      "Paste below to credit your account immediately",
    ],
  },
  {
    id: "CBE",
    name: "Commercial Bank of Ethiopia (CBE)",
    account: "1000123456789",
    holder: "Friends Bingo PLC",
    icon: "🏦",
    guide: [
      "Open CBE Mobile or CBE Birr",
      "Transfer to account 1000123456789 (Friends Bingo PLC)",
      "Copy the transaction reference number (e.g. FT24...)",
      "Submit below for instant verification",
    ],
  },
];

export default function DepositPage() {
  const router = useRouter();
  const createDepositMutation = useCreateDepositMutation();

  useTelegramBackButton(() => {
    router.replace("/wallet");
  }, true);

  const [depositMode, setDepositMode] = useState<"smart" | "manual">("smart");
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>("TELEBIRR");

  // Smart SMS state
  const [smsText, setSmsText] = useState("");
  const [parsedTxId, setParsedTxId] = useState<string | null>(null);
  const [parsedAmount, setParsedAmount] = useState<number | null>(null);

  // Manual form state
  const [manualAmount, setManualAmount] = useState("");
  const [manualRef, setManualRef] = useState(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("fb_pending_deposit_ref") || "";
  });

  const handleSmsChange = (text: string) => {
    setSmsText(text);
    const parsed = parseEthiopianSmsReceipt(text);
    if (parsed.transactionId) {
      setParsedTxId(parsed.transactionId);
      haptics.selection();
    }
    if (parsed.amount) {
      setParsedAmount(parsed.amount);
    }
    if (parsed.provider === "CBE") {
      setSelectedProvider("CBE");
    } else if (parsed.provider === "TELEBIRR") {
      setSelectedProvider("TELEBIRR");
    }
  };

  const handlePasteClipboard = async () => {
    haptics.selection();
    const webApp = getTelegramWebApp();

    if (webApp?.readTextFromClipboard) {
      webApp.readTextFromClipboard((clipText) => {
        if (clipText) {
          handleSmsChange(clipText);
          const msg = "SMS pasted from clipboard!";
          toast.success(msg);
        }
      });
    } else if (navigator.clipboard) {
      try {
        const clipText = await navigator.clipboard.readText();
        if (clipText) {
          handleSmsChange(clipText);
          const msg = "SMS pasted from clipboard!";
          toast.success(msg);
        }
      } catch {
        const pasteMsg = "Please paste your SMS receipt in the box below";
        toast.info(pasteMsg);
      }
    }
  };

  const handleCopyAccount = (acc: string) => {
    navigator.clipboard?.writeText(acc);
    haptics.notification("success");
    const copyMsg = `Account ${acc} copied!`;
    toast.success(copyMsg);
  };

  const handleSmartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const txId = parsedTxId || smsText.trim();
    const amount = parsedAmount || 100;

    if (!txId) {
      const errValidation = "Please paste a valid Telebirr or CBE receipt SMS";
      toast.error(errValidation);
      return;
    }

    try {
      localStorage.setItem("fb_pending_deposit_ref", txId);
      const res = await createDepositMutation.mutateAsync({
        amount,
        provider: selectedProvider,
        referenceNumber: txId,
      });

      haptics.notification("success");
      const resMsg = res?.message || "Deposit submitted! Balance will update shortly.";
      toast.success(resMsg);
      localStorage.removeItem("fb_pending_deposit_ref");
      router.push("/wallet");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Deposit verification failed";
      toast.error(msg);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(manualAmount);
    if (!amt || amt < 10) {
      const minDepositMsg = "Minimum deposit is 10 ETB";
      toast.error(minDepositMsg);
      return;
    }
    if (!manualRef || manualRef.trim().length < 5) {
      const refMsg = "Please enter a valid transaction reference number";
      toast.error(refMsg);
      return;
    }

    try {
      localStorage.setItem("fb_pending_deposit_ref", manualRef);
      const res = await createDepositMutation.mutateAsync({
        amount: amt,
        provider: selectedProvider,
        referenceNumber: manualRef.trim(),
      });

      haptics.notification("success");
      const successMsg = res?.message || "Deposit submitted successfully!";
      toast.success(successMsg);
      localStorage.removeItem("fb_pending_deposit_ref");
      router.push("/wallet");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to submit deposit";
      toast.error(msg);
    }
  };

  const activeMerchant = MERCHANTS.find((m) => m.id === selectedProvider) || MERCHANTS[0];

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-foreground">Deposit Funds</h2>
          <p className="text-xs text-muted-foreground">Instant credit via Telebirr or CBE</p>
        </div>

        {/* Smart vs Manual Mode Toggle */}
        <div className="flex rounded-xl border border-border bg-card p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setDepositMode("smart");
            }}
            className={`rounded-lg px-3 py-1.5 transition ${
              depositMode === "smart"
                ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            ⚡ Smart SMS
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setDepositMode("manual");
            }}
            className={`rounded-lg px-3 py-1.5 transition ${
              depositMode === "manual"
                ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Manual
          </button>
        </div>
      </div>

      {/* Merchant Account Card */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-colors">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{activeMerchant.icon}</span>
            <div>
              <p className="text-xs font-bold text-foreground">{activeMerchant.name}</p>
              <p className="text-[10px] text-muted-foreground">{activeMerchant.holder}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleCopyAccount(activeMerchant.account)}
            className="flex items-center gap-1 rounded-xl bg-purple-700/10 border border-purple-700/20 px-3 py-1.5 text-xs font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
          >
            <span>📋</span>
            <span>Copy Account</span>
          </button>
        </div>

        <div className="rounded-xl bg-surface-raised border border-border p-2.5 text-center">
          <span className="text-lg font-mono font-black text-amber-600 dark:text-amber-400 tracking-wider">
            {activeMerchant.account}
          </span>
        </div>
      </div>

      {depositMode === "smart" ? (
        /* SMART SMS PARSER SECTION */
        <form onSubmit={handleSmartSubmit} className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                Paste SMS Confirmation Receipt
              </label>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-[11px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
              >
                📋 Paste from Clipboard
              </button>
            </div>

            <textarea
              rows={4}
              value={smsText}
              onChange={(e) => handleSmsChange(e.target.value)}
              placeholder="e.g. You have transferred 100 ETB to Friends Bingo. Txn ID: CC12345678..."
              className="w-full rounded-xl border border-border bg-surface-raised p-3 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
            />

            {/* Extracted Details Box */}
            {parsedTxId && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">✓ Detected Receipt</span>
                <div className="mt-1 flex items-center justify-between text-foreground">
                  <span>Tx ID: <strong>{parsedTxId}</strong></span>
                  {parsedAmount && (
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {parsedAmount.toLocaleString()} {CURRENCY}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={createDepositMutation.isPending || !parsedTxId}
            className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3.5 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            {createDepositMutation.isPending ? "VERIFYING..." : "⚡ VERIFY & CREDIT INSTANTLY"}
          </button>
        </form>
      ) : (
        /* MANUAL TRANSFER FORM */
        <form onSubmit={handleManualSubmit} className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-sm">
            <div>
              <label className="text-xs font-bold text-foreground">Amount ({CURRENCY})</label>
              <input
                type="number"
                min="10"
                step="1"
                placeholder="100"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-foreground">Transaction Reference ID</label>
              <input
                type="text"
                placeholder="e.g. FT24123ABCDE or CC891234"
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={createDepositMutation.isPending}
            className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3.5 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            {createDepositMutation.isPending ? "SUBMITTING..." : "CONFIRM DEPOSIT"}
          </button>
        </form>
      )}

      {/* Step-by-Step Instructions Accordion */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-colors">
        <h4 className="text-xs font-bold text-foreground mb-2">How to Deposit:</h4>
        <ol className="list-decimal pl-4 space-y-1 text-[11px] text-muted-foreground">
          {activeMerchant.guide.map((step, idx) => (
            <li key={idx}>{step}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { PaymentSource } from "../cartela-reservation";
import { haptics } from "@/lib/telegram/haptics";
import { useTranslations } from "next-intl";

interface RegistrationDockProps {
  selectedCount: number;
  entryFee: number;
  bonusCartelasAvailable: number;
  paymentSource: PaymentSource;
  onPaymentSourceChange: (source: PaymentSource) => void;
  onConfirm: () => void;
  isSubmitting?: boolean;
  holdSecondsRemaining?: number | null;
}

export function RegistrationDock({
  selectedCount,
  entryFee,
  bonusCartelasAvailable,
  paymentSource,
  onPaymentSourceChange,
  onConfirm,
  isSubmitting = false,
  holdSecondsRemaining,
}: RegistrationDockProps) {
  const t = useTranslations();
  const totalPrice = paymentSource === "BONUS" ? 0 : selectedCount * entryFee;

  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur-xl animate-in slide-in-from-bottom-5 duration-200">
      <div className="mx-auto flex max-w-md flex-col gap-2.5">
        {/* Hold timer alert if reservation active */}
        {holdSecondsRemaining !== null && holdSecondsRemaining !== undefined && (
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-400">
            <span className="flex items-center gap-1">
              <span>⏳</span>
              <span>Reserved for you</span>
            </span>
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5">
              {holdSecondsRemaining}s left
            </span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 font-medium">
              {selectedCount} {selectedCount === 1 ? "Cartela" : "Cartelas"} selected
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-black text-white">
                {paymentSource === "BONUS" ? "FREE" : totalPrice.toLocaleString()}
              </span>
              {paymentSource !== "BONUS" && (
                <span className="text-xs font-bold text-amber-400">ETB</span>
              )}
            </div>
          </div>

          {/* Payment Source Toggle: Wallet vs Bonus Cartelas */}
          {bonusCartelasAvailable > 0 && (
            <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  onPaymentSourceChange("WALLET");
                }}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  paymentSource === "WALLET"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  onPaymentSourceChange("BONUS");
                }}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  paymentSource === "BONUS"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "text-amber-400/80 hover:text-amber-300"
                }`}
              >
                🎁 Bonus ({bonusCartelasAvailable})
              </button>
            </div>
          )}
        </div>

        {/* Confirmation Button */}
        <button
          type="button"
          onClick={() => {
            haptics.impact("heavy");
            onConfirm();
          }}
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
        >
          {isSubmitting ? (
            <span>REGISTERING...</span>
          ) : (
            <>
              <span>🎟️</span>
              <span>{t("confirm")} & Play</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

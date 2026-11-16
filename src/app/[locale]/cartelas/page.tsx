"use client";

import React, { useState } from "react";
import { useCurrentOperations } from "@/features/games";
import { useAvailableCartelas, useRegisterCartelaMutation } from "@/features/cartelas";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";

export default function CartelasCatalogPage() {
  const router = useRouter();
  const t = useTranslations();
  const { data: operations } = useCurrentOperations();

  const targetSession =
    operations?.registrationOpenGame ||
    operations?.liveGame ||
    null;

  const sessionId = targetSession?.id;
  const entryFee = targetSession?.entryFee ?? 10;

  const { data: availableData, isLoading } = useAvailableCartelas(sessionId);
  const registerMutation = useRegisterCartelaMutation();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Default mock cartelas if empty from API in dev
  const cartelasList =
    availableData?.cartelas?.length
      ? availableData.cartelas
      : Array.from({ length: 60 }, (_, i) => ({
          id: `cartela-${i + 1}`,
          cartelaNumber: i + 1,
        }));

  const toggleSelect = (id: string) => {
    haptics.selection();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRegister = async () => {
    if (!sessionId || selectedIds.length === 0) return;

    haptics.impact("medium");

    try {
      // Register selected cartelas sequentially or in bulk
      for (const cartelaId of selectedIds) {
        await registerMutation.mutateAsync({ sessionId, cartelaId });
      }

      const successMsg = t("buySuccess");
      toast.success(successMsg);
      router.push("/play");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Registration failed. Check wallet balance.";
      toast.error(msg);
    }
  };

  const totalCost = selectedIds.length * entryFee;

  return (
    <div className="space-y-4">
      {/* Session summary banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Registration For
            </span>
            <h2 className="text-base font-black text-white">
              Game #{targetSession?.gameNumber ?? "Next"}
            </h2>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Price per Card
            </span>
            <p className="text-base font-black text-amber-400">{entryFee} ETB</p>
          </div>
        </div>
      </div>

      {/* Cartelas Selection Grid */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            {t("selectCartelasToBuy")}
          </h3>
          <span className="text-xs text-blue-400 font-semibold">
            {selectedIds.length} Selected
          </span>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 25 }).map((_, i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl bg-slate-800/60"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-[50vh] overflow-y-auto pr-1">
            {cartelasList.map((c) => {
              const isSelected = selectedIds.includes(c.id);

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleSelect(c.id)}
                  className={`flex h-12 flex-col items-center justify-center rounded-xl border text-xs font-bold transition-all active:scale-95 ${
                    isSelected
                      ? "border-blue-400 bg-blue-600 text-white shadow-md shadow-blue-600/40 ring-2 ring-blue-400/50"
                      : "border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <span className="text-[9px] opacity-70">#</span>
                  <span className="text-sm font-black">{c.cartelaNumber}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Checkout / Registration Footer */}
      <div className="sticky bottom-20 rounded-2xl border border-slate-700 bg-slate-900/95 p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-slate-400">Total Purchase</p>
            <p className="text-lg font-black text-amber-400">{totalCost} ETB</p>
          </div>
          <span className="text-xs text-slate-400">
            {selectedIds.length} Cartela{selectedIds.length !== 1 ? "s" : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={handleRegister}
          disabled={selectedIds.length === 0 || registerMutation.isPending}
          className={`w-full rounded-xl py-3 text-sm font-black transition-all ${
            selectedIds.length > 0 && !registerMutation.isPending
              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30 hover:brightness-110 active:scale-95"
              : "bg-slate-800 text-slate-500 cursor-not-allowed"
          }`}
        >
          {registerMutation.isPending
            ? "Registering..."
            : selectedIds.length === 0
            ? "Select at least 1 Cartela"
            : `CONFIRM & BUY (${totalCost} ETB)`}
        </button>
      </div>
    </div>
  );
}

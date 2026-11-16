"use client";

import React, { useState, useMemo } from "react";
import { useCurrentOperations } from "@/features/games";
import { useAvailableCartelas, useRegisterCartelaMutation, useMyCartelas } from "@/features/cartelas";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { CartelaGridPicker, GridCartelaItem } from "@/features/cartelas/components/cartela-grid-picker";
import { RegistrationDock } from "@/features/cartelas/components/registration-dock";
import { PaymentSource, getBlockedReasonMessage } from "@/features/cartelas/cartela-reservation";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";

export default function CartelasCatalogPage() {
  const router = useRouter();
  const t = useTranslations();
  const { data: operations } = useCurrentOperations();
  const { data: wallet } = useWalletQuery();

  useTelegramBackButton(() => {
    router.replace("/");
  }, true);

  // Active game vs Next round toggle
  const [targetRound, setTargetRound] = useState<"current" | "next">("current");

  const targetSession =
    targetRound === "next" && operations?.registrationOpenGame
      ? operations.registrationOpenGame
      : operations?.registrationOpenGame ||
        operations?.liveGame ||
        null;

  const sessionId = targetSession?.id;
  const entryFee = targetSession?.entryFee ?? 10;

  const { data: availableData, isLoading } = useAvailableCartelas(sessionId);
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const registerMutation = useRegisterCartelaMutation();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [paymentSource, setPaymentSource] = useState<PaymentSource>("WALLET");
  const [blockedErrors, setBlockedErrors] = useState<string[] | null>(null);

  const myOwnedIds = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);

  // Construct full 1-60 matrix items
  const gridItems: GridCartelaItem[] = useMemo(() => {
    const rawList = availableData?.cartelas || [];

    // Generate full numbers 1 through 60 (or available max)
    const totalCount = Math.max(60, rawList.length);
    return Array.from({ length: totalCount }, (_, i) => {
      const num = i + 1;
      const found = rawList.find((c) => c.cartelaNumber === num);
      const id = found?.id || `cartela-${num}`;
      const isOwned = myOwnedIds.has(id);
      const isAvail = Boolean(found && !isOwned);
      const isTaken = !found && !isOwned;

      return {
        id,
        cartelaNumber: num,
        isAvailable: isAvail,
        isOwnedByMe: isOwned,
        isTakenByOther: isTaken,
      };
    });
  }, [availableData?.cartelas, myOwnedIds]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectRandom = (count: number) => {
    const available = gridItems.filter(
      (c) => c.isAvailable && !selectedIds.includes(c.id),
    );
    if (available.length === 0) return;

    // Shuffle and pick
    const shuffled = [...available].sort(() => 0.5 - Math.random());
    const picked = shuffled.slice(0, count).map((c) => c.id);
    setSelectedIds((prev) => [...prev, ...picked]);
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  const handleRegister = async () => {
    if (!sessionId || selectedIds.length === 0) return;

    try {
      await registerMutation.mutateAsync({
        sessionId,
        cartelaIds: selectedIds,
      });

      const successMsg = t("buySuccess");
      toast.success(successMsg);
      haptics.notification("success");
      setSelectedIds([]);
      router.push("/play");
    } catch (err: unknown) {
      haptics.notification("error");
      const errData = (err as { response?: { data?: { message?: string; blockedReasons?: string[] } } })?.response?.data;
      if (errData?.blockedReasons && Array.isArray(errData.blockedReasons)) {
        setBlockedErrors(
          errData.blockedReasons.map((reasonStr: string) =>
            getBlockedReasonMessage(reasonStr as Parameters<typeof getBlockedReasonMessage>[0])
          )
        );
      } else {
        const errorMsg = errData?.message || "Failed to register cartelas";
        toast.error(errorMsg);
      }
    }
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Round Header & Advance Booking Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Registration Arena
            </span>
            <h2 className="text-lg font-black text-white">
              Game #{targetSession?.gameNumber ?? "—"}
            </h2>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Card Price
            </span>
            <div className="text-lg font-black text-amber-400">
              {entryFee} <span className="text-xs text-slate-400">ETB</span>
            </div>
          </div>
        </div>

        {/* Advance Next Round Tab */}
        {operations?.registrationOpenGame && operations?.liveGame && (
          <div className="mt-3 flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setTargetRound("current");
              }}
              className={`flex-1 rounded-lg py-1.5 transition ${
                targetRound === "current"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Current Round
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setTargetRound("next");
              }}
              className={`flex-1 rounded-lg py-1.5 transition ${
                targetRound === "next"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-indigo-400/80 hover:text-indigo-300"
              }`}
            >
              Next Game #{operations.registrationOpenGame.gameNumber}
            </button>
          </div>
        )}
      </div>

      {/* Blocked Cartelas Warning Dialog */}
      {blockedErrors && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-300">
          <div className="flex items-center justify-between font-bold text-rose-400 mb-1">
            <span>⚠️ Could not reserve some cards</span>
            <button
              type="button"
              onClick={() => setBlockedErrors(null)}
              className="text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <ul className="list-disc pl-4 space-y-0.5">
            {blockedErrors.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Cartelas Matrix Grid Picker */}
      {isLoading ? (
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 25 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-900 border border-slate-800" />
          ))}
        </div>
      ) : (
        <CartelaGridPicker
          cartelas={gridItems}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelect}
          onSelectRandom={handleSelectRandom}
          onClearSelection={handleClearSelection}
        />
      )}

      {/* Sticky Bottom Action Dock */}
      <RegistrationDock
        selectedCount={selectedIds.length}
        entryFee={entryFee}
        bonusCartelasAvailable={wallet?.bonusCartelas ?? 0}
        paymentSource={paymentSource}
        onPaymentSourceChange={setPaymentSource}
        onConfirm={handleRegister}
        isSubmitting={registerMutation.isPending}
      />
    </div>
  );
}

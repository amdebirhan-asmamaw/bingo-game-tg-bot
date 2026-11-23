"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  BulkRegistrationBar,
  CartelaPickerGrid,
  useAvailableCartelas,
  useMyCartelas,
  useRegisterCartelaMutation,
  type AvailableCartelaItem,
  type RegistrationPaymentSource,
} from "@/features/cartelas";
import type { WalletInfo } from "@/features/wallet/wallet.types";
import { haptics } from "@/lib/telegram/haptics";
import {
  useCancelReservationMutation,
  useConfirmReservationMutation,
  useRegistrationStateQuery,
  useReserveCartelaMutation,
} from "../../games.queries";
import type { CartelaReservationResult, GameSession } from "../../games.types";

// Only shown after the player holds a card: keep it out of the arena's initial chunk.
const CartelaReservationSheet = dynamic(
  () => import("../cartela-reservation-sheet").then((m) => m.CartelaReservationSheet),
  { ssr: false },
);

interface ArenaRegistrationPanelProps {
  sessionId: string;
  session: GameSession;
  wallet: WalletInfo | null | undefined;
}

export function ArenaRegistrationPanel({ sessionId, session, wallet }: ArenaRegistrationPanelProps) {
  const t = useTranslations();
  const { isAuthenticated, requireAuth } = useAuth();
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: availableData } = useAvailableCartelas(sessionId);
  const { data: registrationState } = useRegistrationStateQuery(sessionId, true);
  const registerMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const confirmReservationMutation = useConfirmReservationMutation();
  const cancelReservationMutation = useCancelReservationMutation();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [paymentSource, setPaymentSource] = useState<RegistrationPaymentSource>("MONEY_WALLET");
  const [activeReservation, setActiveReservation] = useState<CartelaReservationResult | null>(null);

  const canUseBonus = Boolean(wallet && wallet.bonusCartelas > 0 && !session.isBigGame);
  const canUseBigTicket = Boolean(wallet && wallet.bigGameTicketBalance > 0 && session.isBigGame);

  const myCartelaIds = useMemo(() => new Set(myCartelas.map((c) => c.id)), [myCartelas]);
  const heldByOthers = useMemo(() => {
    const held = new Set<string>();
    (registrationState?.reservedCartelas ?? []).forEach((r) => {
      if (r.owner === "RESERVED_OTHER") held.add(r.cartelaId);
    });
    (registrationState?.registeredCartelas ?? []).forEach((r) => {
      if (r.owner === "OTHER") held.add(r.cartelaId);
    });
    return held;
  }, [registrationState]);

  const pickerItems: AvailableCartelaItem[] = useMemo(
    () =>
      (availableData?.cartelas || []).map((c) => ({
        id: c.id,
        cartelaNumber: c.cartelaNumber,
        matrix: c.matrix,
        isOwned: myCartelaIds.has(c.id),
        isHeld: heldByOthers.has(c.id),
      })),
    [availableData?.cartelas, heldByOthers, myCartelaIds],
  );
  const pickerById = useMemo(() => new Map(pickerItems.map((p) => [p.id, p])), [pickerItems]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const freeItems = () => pickerItems.filter((c) => !c.isOwned && !c.isHeld);

  const handleQuickPick = (count: number) => {
    const additions = freeItems()
      .filter((c) => !selectedIds.has(c.id))
      .slice(0, count)
      .map((c) => c.id);
    setSelectedIds((prev) => new Set([...prev, ...additions]));
  };

  const handleFilterPick = (type: "odds" | "evens" | "random" | "clear") => {
    if (type === "clear") {
      setSelectedIds(new Set());
      return;
    }
    const available = freeItems();
    const picked =
      type === "random"
        ? [...available].sort(() => 0.5 - Math.random()).slice(0, 3)
        : available.filter((c) => (type === "odds" ? c.cartelaNumber % 2 !== 0 : c.cartelaNumber % 2 === 0)).slice(0, 5);
    setSelectedIds(new Set(picked.map((c) => c.id)));
  };

  const handleQuickReserveSingle = async (cartelaId: string, cartelaNumber: number) => {
    if (!isAuthenticated) {
      requireAuth(() => {
        const signInNote = "Signed in! Tap any card to hold it.";
        toast.info(signInNote);
      }, "guest_prompt");
      return;
    }
    try {
      const res = await reserveMutation.mutateAsync({ sessionId, cartelaId });
      setActiveReservation({ ...res, cartelaNumber: res.cartelaNumber ?? cartelaNumber });
      haptics.selection();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Could not hold cartela";
      toast.error(errMsg);
    }
  };

  const handleRegisterSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const confirmMsg = "Signed in! Review and confirm your cartela purchase.";
        toast.info(confirmMsg);
      }, "guest_prompt");
      return;
    }
    const ids = Array.from(selectedIds);
    try {
      await registerMutation.mutateAsync({
        sessionId,
        slotId: session.gameSlotId || session.gameSlot?.id || session.id,
        cartelas: ids.map((id) => ({ cartelaId: id, cartelaNumber: pickerById.get(id)?.cartelaNumber ?? 1 })),
        cartelaIds: ids,
        paymentSource,
      });
      haptics.notification("success");
      const okMsg = `Registered ${ids.length} cartela(s)!`;
      toast.success(okMsg);
      setSelectedIds(new Set());
    } catch (err) {
      haptics.notification("error");
      const errMsg = err instanceof Error ? err.message : "Failed to register cartelas";
      toast.error(errMsg);
    }
  };

  const singleSelected = selectedIds.size === 1 ? pickerById.get(Array.from(selectedIds)[0]) : undefined;
  const sourceButton = (source: RegistrationPaymentSource, label: string, activeClass: string) => (
    <button
      type="button"
      onClick={() => setPaymentSource(source)}
      className={`flex-1 rounded-xl py-1.5 text-[11px] font-bold tabular-nums transition ${
        paymentSource === source ? `${activeClass} font-black` : "bg-surface-raised text-muted-foreground"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      {(canUseBonus || canUseBigTicket) && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-card p-2">
          {sourceButton(
            "MONEY_WALLET",
            t("useCashBalance"),
            "bg-purple-700 text-white dark:bg-amber-500 dark:text-slate-950",
          )}
          {canUseBonus &&
            sourceButton(
              "BONUS_CARTELA",
              `${t("useBonusCartela")} (${wallet?.bonusCartelas})`,
              "bg-amber-500 text-slate-950",
            )}
          {canUseBigTicket &&
            sourceButton(
              "BIG_GAME_TICKET",
              `${t("useBigGameTicket")} (${wallet?.bigGameTicketBalance})`,
              "bg-amber-500 text-slate-950",
            )}
        </div>
      )}

      {activeReservation ? (
        <CartelaReservationSheet
          reservation={activeReservation}
          entryFee={session.entryFee}
          isConfirming={confirmReservationMutation.isPending}
          isCancelling={cancelReservationMutation.isPending}
          onConfirm={(reservationId) => {
            void confirmReservationMutation
              .mutateAsync({ reservationId, sessionId })
              .then(() => {
                setActiveReservation(null);
                const okMsg = t("buySuccess");
                toast.success(okMsg);
              })
              .catch((err) => {
                const errMsg = err instanceof Error ? err.message : "Confirmation failed";
                toast.error(errMsg);
              });
          }}
          onCancel={(reservationId) => {
            void cancelReservationMutation
              .mutateAsync({ reservationId, sessionId })
              .finally(() => setActiveReservation(null));
          }}
        />
      ) : null}

      <BulkRegistrationBar
        entryFee={paymentSource === "MONEY_WALLET" ? session.entryFee : 0}
        userBalance={wallet?.balance ?? 0}
        selectedCount={selectedIds.size}
        onQuickPick={handleQuickPick}
        onFilterPick={handleFilterPick}
        onRegister={() => void handleRegisterSelected()}
        isRegistering={registerMutation.isPending}
      />

      <CartelaPickerGrid
        cartelas={pickerItems}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        isLoading={!availableData}
      />

      {singleSelected && !activeReservation && (
        <button
          type="button"
          onClick={() => void handleQuickReserveSingle(singleSelected.id, singleSelected.cartelaNumber)}
          disabled={reserveMutation.isPending}
          className="w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-black text-amber-600 dark:text-amber-300"
        >
          ⏱ Hold Single Card #{singleSelected.cartelaNumber} for 10s
        </button>
      )}
    </div>
  );
}

"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  BulkRegistrationBar,
  CartelaPickerGrid,
  registrationCost,
  remainingCartelaSlots,
  useBulkRegisterMutation,
  useCartelaCatalog,
  useMyCartelas,
  useRegisterCartelaMutation,
  type PickerItem,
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
import { buildPickerItems, useRegistrationSelection } from "../../hooks/use-registration-selection";
import { RegistrationCountdown } from "./registration-countdown";

// Only shown after the player holds a card: keep it out of the arena's initial chunk.
const CartelaReservationSheet = dynamic(
  () => import("../cartela-reservation-sheet").then((m) => m.CartelaReservationSheet),
  { ssr: false },
);

interface ArenaRegistrationPanelProps {
  session: GameSession;
  wallet: WalletInfo | null | undefined;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function ArenaRegistrationPanel({ session, wallet }: ArenaRegistrationPanelProps) {
  const t = useTranslations("arena");
  const sessionId = session.id;
  const { requireAuth } = useAuth();
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: catalog = [], isLoading: catalogLoading } = useCartelaCatalog();
  const { data: registration } = useRegistrationStateQuery(sessionId);
  const bulkMutation = useBulkRegisterMutation();
  const singleMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const confirmMutation = useConfirmReservationMutation();
  const cancelMutation = useCancelReservationMutation();

  const [payWithTickets, setPayWithTickets] = useState(false);
  const [reservation, setReservation] = useState<CartelaReservationResult | null>(null);

  const items = useMemo(() => buildPickerItems(catalog, registration, myCartelas), [catalog, registration, myCartelas]);
  const ownedCount = useMemo(() => items.filter((i) => i.state === "mine").length, [items]);
  const remaining = remainingCartelaSlots(session.maxCartelasPerPlayer ?? registration?.maxCartelasPerPlayer, ownedCount);
  const { selectedIds, toggle, quickPick, remove, clear } = useRegistrationSelection(items, remaining);

  const canUseTickets = Boolean(session.isBigGame && (wallet?.bigGameTicketBalance ?? 0) > 0);
  const cost = registrationCost({
    count: selectedIds.size,
    entryFee: session.entryFee,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: wallet?.bonusCartelas ?? 0,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: canUseTickets && payWithTickets,
    tickets: wallet?.bigGameTicketBalance ?? 0,
  });
  const paymentSource = canUseTickets && payWithTickets ? "BIG_GAME_TICKET" : "MONEY_WALLET";

  const register = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const numberOf = new Map(items.map((i) => [i.id, i.cartelaNumber]));
      try {
        if (session.slotId) {
          const result = await bulkMutation.mutateAsync({
            sessionId,
            slotId: session.slotId,
            cartelas: ids.map((id) => ({ cartelaId: id, cartelaNumber: numberOf.get(id) ?? 0 })),
            paymentSource,
          });
          remove(ids);
          if (result.registered.length > 0) {
            haptics.notification("success");
            toast.success(t("registeredCount", { count: result.registered.length }));
          }
          if (result.failures.length > 0) {
            haptics.notification("warning");
            toast.error(result.failures[0].reason || t("someCartelasFailed", { count: result.failures.length }));
          }
          return;
        }
        // No slot id (legacy payload): register one by one on the session.
        for (const id of ids) await singleMutation.mutateAsync({ sessionId, cartelaId: id, paymentSource });
        remove(ids);
        haptics.notification("success");
        toast.success(t("registeredCount", { count: ids.length }));
      } catch (err) {
        haptics.notification("error");
        toast.error(errorMessage(err, t("registerFailed")));
      }
    },
    [items, session.slotId, sessionId, paymentSource, bulkMutation, singleMutation, remove, t],
  );

  const handleRegister = () => {
    const ids = [...selectedIds];
    requireAuth(() => void register(ids), "guest_prompt");
  };

  const hold = useCallback(
    async (item: PickerItem) => {
      try {
        const res = await reserveMutation.mutateAsync({ sessionId, cartelaId: item.id, cartelaNumber: item.cartelaNumber });
        haptics.selection();
        setReservation(res);
      } catch (err) {
        toast.error(errorMessage(err, t("holdFailed")));
      }
    },
    [reserveMutation, sessionId, t],
  );

  const handleHold = (item: PickerItem) => requireAuth(() => void hold(item), "guest_prompt");

  const handleConfirm = (reservationId: string) => {
    confirmMutation.mutate(
      { reservationId, sessionId },
      {
        onSuccess: () => {
          setReservation(null);
          clear();
          haptics.notification("success");
          toast.success(t("registeredCount", { count: 1 }));
        },
        onError: (err) => toast.error(errorMessage(err, t("registerFailed"))),
      },
    );
  };

  const handleCancel = useCallback(
    (reservationId: string) => {
      setReservation((current) => (current?.id === reservationId ? null : current));
      cancelMutation.mutate({ reservationId, sessionId });
    },
    [cancelMutation, sessionId],
  );

  const singlePrice = registrationCost({
    count: 1,
    entryFee: session.entryFee,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: wallet?.bonusCartelas ?? 0,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: false,
    tickets: 0,
  }).cashCost;

  return (
    <div className="space-y-3">
      <RegistrationCountdown scheduledStartAt={session.scheduledStartAt ?? null} entryFee={session.entryFee} isFree={Boolean(session.isBonus)} />

      {canUseTickets && (
        <div className="flex gap-1.5 rounded-2xl border border-border bg-card p-1.5" role="radiogroup">
          {([false, true] as const).map((tickets) => (
            <button
              key={String(tickets)}
              type="button"
              role="radio"
              aria-checked={payWithTickets === tickets}
              onClick={() => setPayWithTickets(tickets)}
              className={`flex-1 rounded-xl py-2 text-[11px] font-bold tabular-nums transition ${
                payWithTickets === tickets ? "bg-purple-800 text-white dark:bg-amber-500 dark:text-slate-950" : "text-muted-foreground"
              }`}
            >
              {tickets ? `${t("payWithTickets")} (${wallet?.bigGameTicketBalance ?? 0})` : t("payWithBalance")}
            </button>
          ))}
        </div>
      )}

      {reservation && (
        <CartelaReservationSheet
          reservation={reservation}
          priceLabel={singlePrice > 0 ? singlePrice.toLocaleString() : null}
          isConfirming={confirmMutation.isPending}
          isCancelling={cancelMutation.isPending}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}

      <BulkRegistrationBar
        selectedCount={selectedIds.size}
        remaining={remaining}
        cost={cost}
        cashBalance={wallet?.balance ?? 0}
        isRegistering={bulkMutation.isPending || singleMutation.isPending}
        onQuickPick={quickPick}
        onClear={clear}
        onRegister={handleRegister}
      />

      <CartelaPickerGrid
        items={items}
        selectedIds={selectedIds}
        onToggleSelect={toggle}
        onHoldPreview={handleHold}
        isLoading={catalogLoading}
        disabled={reserveMutation.isPending || remaining <= 0}
      />
    </div>
  );
}

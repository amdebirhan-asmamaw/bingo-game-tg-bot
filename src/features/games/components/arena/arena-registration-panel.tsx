"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, Eye, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  BulkRegistrationBar,
  CartelaCard,
  CartelaPickerGrid,
  canUseBonusCartelas,
  registrationCost,
  remainingCartelaSlots,
  useBulkRegisterMutation,
  useBulkReserveMutation,
  useCartelaCatalog,
  useMyCartelas,
  useRegisterCartelaMutation,
  type PickerItem,
} from "@/features/cartelas";
import type { WalletInfo } from "@/features/wallet/wallet.types";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import {
  useCancelReservationMutation,
  useConfirmReservationMutation,
  useRegistrationStateQuery,
  useReserveCartelaMutation,
} from "../../games.queries";
import type { CartelaReservationResult, GameSession } from "../../games.types";
import { buildPickerItems, useRegistrationSelection } from "../../hooks/use-registration-selection";
import { RegistrationCountdown } from "./registration-countdown";

const NO_MARKS: ReadonlySet<number> = new Set();

// Only shown after the player holds card(s): keep out of the arena's initial chunk.
const CartelaReservationSheet = dynamic(
  () => import("../cartela-reservation-sheet").then((m) => m.CartelaReservationSheet),
  { ssr: false },
);
const BulkCartelaReviewSheet = dynamic(
  () => import("../bulk-cartela-review-sheet").then((m) => m.BulkCartelaReviewSheet),
  { ssr: false },
);

interface ArenaRegistrationPanelProps {
  session: GameSession;
  wallet: WalletInfo | null | undefined;
  /** True when shown inline during MANUAL PLAYING mode (hide pre-start countdown). */
  inPlayMode?: boolean;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function ArenaRegistrationPanel({
  session,
  wallet,
  inPlayMode = false,
}: ArenaRegistrationPanelProps) {
  const t = useTranslations("arena");
  const sessionId = session.id;
  const { requireAuth } = useAuth();
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: catalog = [], isLoading: catalogLoading } = useCartelaCatalog();
  const { data: registration } = useRegistrationStateQuery(sessionId);
  const bulkMutation = useBulkRegisterMutation();
  const bulkReserveMutation = useBulkReserveMutation();
  const singleMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const confirmMutation = useConfirmReservationMutation();
  const cancelMutation = useCancelReservationMutation();

  const [payWithTickets, setPayWithTickets] = useState(false);
  const [reservation, setReservation] = useState<CartelaReservationResult | null>(null);
  const [bulkReservations, setBulkReservations] = useState<CartelaReservationResult[]>([]);
  const [isConfirmingBulk, setIsConfirmingBulk] = useState(false);
  const [previewOwnedId, setPreviewOwnedId] = useState<string | null>(null);

  const items = useMemo(() => buildPickerItems(catalog, registration, myCartelas), [catalog, registration, myCartelas]);
  const ownedCount = useMemo(() => items.filter((i) => i.state === "mine").length, [items]);
  const remaining = remainingCartelaSlots(
    session.maxCartelasPerPlayer ?? registration?.maxCartelasPerPlayer,
    ownedCount,
    {
      category: session.category,
      remainingFreeCartelas: registration?.remainingFreeCartelas,
    },
  );
  const { selectedIds, toggle, quickPick, remove, clear } = useRegistrationSelection(items, remaining);

  const canUseTickets = Boolean(session.isBigGame && (wallet?.bigGameTicketBalance ?? 0) > 0);
  const bonusBalance = canUseBonusCartelas(session.category) ? (wallet?.bonusCartelas ?? 0) : 0;

  const cost = registrationCost({
    count: selectedIds.size,
    entryFee: session.entryFee,
    category: session.category,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: bonusBalance,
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
        const res = await reserveMutation.mutateAsync({
          sessionId,
          slotId: session.slotId,
          cartelaId: item.id,
          cartelaNumber: item.cartelaNumber,
        });
        haptics.selection();
        setBulkReservations([]);
        setReservation(res);
      } catch (err) {
        toast.error(errorMessage(err, t("holdFailed")));
      }
    },
    [reserveMutation, sessionId, session.slotId, t],
  );

  const holdBulk = useCallback(
    async (pickedItems: PickerItem[]) => {
      const numberById = new Map(pickedItems.map((i) => [i.id, i.cartelaNumber]));
      try {
        const res = await bulkReserveMutation.mutateAsync({
          sessionId,
          slotId: session.slotId,
          cartelaIds: pickedItems.map((i) => i.id),
          numberById,
        });
        if (res.reservations.length > 0) {
          haptics.selection();
          setReservation(null);
          setBulkReservations(res.reservations);
          remove(res.reservations.map((r) => r.cartelaId));
        }
        if (res.failures.length > 0) {
          toast.error(res.failures[0].reason || t("someCartelasFailed", { count: res.failures.length }));
        }
      } catch (err) {
        toast.error(errorMessage(err, t("holdFailed")));
      }
    },
    [bulkReserveMutation, sessionId, session.slotId, remove, t],
  );

  const handleHold = (item: PickerItem) => requireAuth(() => void hold(item), "guest_prompt");
  const handleBulkHold = (pickedItems: PickerItem[]) =>
    requireAuth(() => void holdBulk(pickedItems), "guest_prompt");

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

  const handleRemoveOneBulk = useCallback(
    (reservationId: string) => {
      setBulkReservations((curr) => curr.filter((r) => r.id !== reservationId));
      cancelMutation.mutate({ reservationId, sessionId });
    },
    [cancelMutation, sessionId],
  );

  const handleCancelAllBulk = useCallback(() => {
    const toCancel = [...bulkReservations];
    setBulkReservations([]);
    toCancel.forEach((r) => cancelMutation.mutate({ reservationId: r.id, sessionId }));
  }, [bulkReservations, cancelMutation, sessionId]);

  const handleConfirmAllBulk = useCallback(async () => {
    if (bulkReservations.length === 0) return;
    setIsConfirmingBulk(true);
    let confirmed = 0;
    const failedIds = new Set<string>();
    try {
      for (const r of bulkReservations) {
        try {
          await confirmMutation.mutateAsync({ reservationId: r.id, sessionId });
          confirmed += 1;
        } catch (err) {
          failedIds.add(r.id);
          toast.error(errorMessage(err, t("registerFailed")));
        }
      }
      if (confirmed > 0) {
        haptics.notification("success");
        toast.success(t("registeredCount", { count: confirmed }));
      }
      setBulkReservations((curr) => curr.filter((r) => failedIds.has(r.id)));
      clear();
    } finally {
      setIsConfirmingBulk(false);
    }
  }, [bulkReservations, confirmMutation, sessionId, clear, t]);

  const singlePrice = registrationCost({
    count: 1,
    entryFee: session.entryFee,
    category: session.category,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: bonusBalance,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: false,
    tickets: 0,
  }).cashCost;

  const bulkCost = registrationCost({
    count: bulkReservations.length,
    entryFee: session.entryFee,
    category: session.category,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: bonusBalance,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: canUseTickets && payWithTickets,
    tickets: wallet?.bigGameTicketBalance ?? 0,
  });

  const previewOwnedCard = myCartelas.find((c) => c.id === previewOwnedId) ?? null;

  return (
    <div className="space-y-3">
      {!inPlayMode && (
        <RegistrationCountdown
          scheduledStartAt={session.scheduledStartAt ?? null}
          entryFee={session.entryFee}
          isFree={Boolean(session.isBonus)}
        />
      )}

      {/* Registered cartela chips + inline 5x5 board preview */}
      {myCartelas.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/5 p-3">
          <div className="flex items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {t("myCartelas", { count: myCartelas.length })}
            </span>
            <span className="text-[10px] font-semibold text-muted-foreground">Tap to view board</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {myCartelas.map((card) => {
              const active = card.id === previewOwnedId;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setPreviewOwnedId(active ? null : card.id);
                  }}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-black tabular-nums transition ${
                    active
                      ? "border-emerald-500 bg-emerald-600 text-white"
                      : "border-emerald-500/40 bg-card text-foreground"
                  }`}
                >
                  <Eye className="h-3 w-3" />#{card.cartelaNumber}
                </button>
              );
            })}
          </div>
          {previewOwnedCard && (
            <div className="pt-2 flex flex-col items-center gap-2">
              <CartelaCard
                cartelaNumber={previewOwnedCard.cartelaNumber}
                matrix={previewOwnedCard.matrix}
                markedIndices={NO_MARKS}
                isInteractive={false}
              />
              <button
                type="button"
                onClick={() => setPreviewOwnedId(null)}
                className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
                {t("close")}
              </button>
            </div>
          )}
        </div>
      )}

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

      {bulkReservations.length > 0 && (
        <BulkCartelaReviewSheet
          sessionId={sessionId}
          reservations={bulkReservations}
          totalCostLabel={
            bulkCost.ticketsUsed > 0
              ? `${bulkCost.ticketsUsed} ${t("tickets")}`
              : `${bulkCost.cashCost.toLocaleString()} ${CURRENCY}`
          }
          isConfirming={isConfirmingBulk}
          onRemoveOne={handleRemoveOneBulk}
          onCancelAll={handleCancelAllBulk}
          onConfirmAll={() => void handleConfirmAllBulk()}
        />
      )}

      <BulkRegistrationBar
        selectedCount={selectedIds.size}
        remaining={remaining}
        cost={cost}
        cashBalance={wallet?.balance ?? 0}
        isRegistering={bulkMutation.isPending || singleMutation.isPending || bulkReserveMutation.isPending}
        onQuickPick={quickPick}
        onClear={clear}
        onRegister={handleRegister}
      />

      {remaining <= 0 && (
        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-300">
          Maximum cartelas reached for this {session.category === "BONUS" ? "bonus" : ""} session.
        </p>
      )}

      <CartelaPickerGrid
        items={items}
        selectedIds={selectedIds}
        onToggleSelect={toggle}
        onHoldPreview={handleHold}
        onBulkHoldPreview={handleBulkHold}
        isLoading={catalogLoading}
        disabled={
          reserveMutation.isPending ||
          bulkReserveMutation.isPending ||
          (remaining <= 0 && !items.some((i) => i.state === "heldByMe"))
        }
      />
    </div>
  );
}

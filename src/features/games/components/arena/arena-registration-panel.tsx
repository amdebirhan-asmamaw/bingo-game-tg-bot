"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  CartelaPickerGrid,
  RegistrationActionDock,
  RegistrationToolbar,
  canUseBonusCartelas,
  registrationCost,
  remainingCartelaSlots,
  sampleWithoutReplacement,
  useBulkRegisterMutation,
  useBulkReserveMutation,
  useCartelaCatalog,
  useMyCartelas,
  useRegisterCartelaMutation,
  type Cartela,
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

  const [selectMode, setSelectMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null);
  const [payWithTickets, setPayWithTickets] = useState(true);
  const [reservation, setReservation] = useState<CartelaReservationResult | null>(null);
  const [bulkReservations, setBulkReservations] = useState<CartelaReservationResult[]>([]);
  const [isConfirmingBulk, setIsConfirmingBulk] = useState(false);
  const [previewOwnedCard, setPreviewOwnedCard] = useState<Cartela | null>(null);

  const items = useMemo(
    () => buildPickerItems(catalog, registration, myCartelas),
    [catalog, registration, myCartelas],
  );
  const ownedCount = useMemo(() => items.filter((i) => i.state === "mine").length, [items]);
  const remaining = remainingCartelaSlots(
    session.maxCartelasPerPlayer ?? registration?.maxCartelasPerPlayer,
    ownedCount,
    {
      category: session.category,
      remainingFreeCartelas: registration?.remainingFreeCartelas,
    },
  );
  const { selectedIds, toggle, remove, clear } = useRegistrationSelection(items, remaining);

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

  const handleSelectModeChange = useCallback(
    (enabled: boolean) => {
      setSelectMode(enabled);
      if (!enabled) clear();
    },
    [clear],
  );

  const handleShuffle = useCallback(() => {
    if (catalog.length === 0) return;
    setShuffledIds(sampleWithoutReplacement(catalog, catalog.length).map((c) => c.id));
  }, [catalog]);

  const holdSingle = useCallback(
    async (item: PickerItem) => {
      try {
        const res = await reserveMutation.mutateAsync({
          sessionId,
          slotId: session.slotId,
          cartelaId: item.id,
          cartelaNumber: item.cartelaNumber,
        });
        haptics.selection();
        setPreviewOwnedCard(null);
        setBulkReservations([]);
        setReservation(res);
      } catch (err) {
        toast.error(errorMessage(err, t("holdFailed")));
      }
    },
    [reserveMutation, sessionId, session.slotId, t],
  );

  const registerDirect = useCallback(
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
            setSelectMode(false);
          }
          if (result.failures.length > 0) {
            toast.error(result.failures[0].reason || t("someCartelasFailed", { count: result.failures.length }));
          }
          return;
        }
        for (const id of ids) await singleMutation.mutateAsync({ sessionId, cartelaId: id, paymentSource });
        remove(ids);
        setSelectMode(false);
        haptics.notification("success");
        toast.success(t("registeredCount", { count: ids.length }));
      } catch (err) {
        toast.error(errorMessage(err, t("registerFailed")));
      }
    },
    [items, session.slotId, sessionId, paymentSource, bulkMutation, singleMutation, remove, t],
  );

  const openBulkReview = useCallback(async () => {
    const pickedItems = items.filter((i) => selectedIds.has(i.id) && i.state === "available");
    if (pickedItems.length === 0) return;
    if (inPlayMode) {
      await registerDirect(pickedItems.map((i) => i.id));
      return;
    }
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
        setPreviewOwnedCard(null);
        setBulkReservations(res.reservations);
        remove(res.reservations.map((r) => r.cartelaId));
      }
      if (res.failures.length > 0) {
        toast.error(res.failures[0].reason || t("someCartelasFailed", { count: res.failures.length }));
      }
    } catch (err) {
      toast.error(errorMessage(err, t("holdFailed")));
    }
  }, [items, selectedIds, inPlayMode, registerDirect, bulkReserveMutation, sessionId, session.slotId, remove, t]);

  const handleHoldSingle = (item: PickerItem) => requireAuth(() => void holdSingle(item), "guest_prompt");
  const handleReviewBulk = () => requireAuth(() => void openBulkReview(), "guest_prompt");

  const handleOwnedGridTap = useCallback(
    (item: PickerItem) => {
      const found = myCartelas.find((c) => c.cartelaId === item.id || c.cartelaNumber === item.cartelaNumber);
      if (found) setPreviewOwnedCard(found);
    },
    [myCartelas],
  );

  const handleConfirmSingle = (reservationId: string) => {
    if (session.isBigGame && reservation && reservation.id === reservationId) {
      singleMutation.mutate(
        {
          sessionId,
          slotId: session.slotId,
          cartelaId: reservation.cartelaId,
          paymentSource,
        },
        {
          onSuccess: () => {
            setReservation(null);
            haptics.notification("success");
            toast.success(t("registeredCount", { count: 1 }));
          },
          onError: (err) => toast.error(errorMessage(err, t("registerFailed"))),
        },
      );
      return;
    }

    confirmMutation.mutate(
      { reservationId, sessionId },
      {
        onSuccess: () => {
          setReservation(null);
          haptics.notification("success");
          toast.success(t("registeredCount", { count: 1 }));
        },
        onError: (err) => toast.error(errorMessage(err, t("registerFailed"))),
      },
    );
  };

  const handleCancelSingle = useCallback(
    (reservationId: string) => {
      setReservation((curr) => (curr?.id === reservationId ? null : curr));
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
    try {
      if (session.isBigGame) {
        if (session.slotId) {
          const result = await bulkMutation.mutateAsync({
            sessionId,
            slotId: session.slotId,
            cartelas: bulkReservations.map((r) => ({
              cartelaId: r.cartelaId,
              cartelaNumber: r.cartelaNumber ?? 0,
            })),
            paymentSource,
          });
          const confirmedIds = new Set(result.registered.map((c) => c.cartelaId));
          if (result.registered.length > 0) {
            haptics.notification("success");
            toast.success(t("registeredCount", { count: result.registered.length }));
            setSelectMode(false);
          }
          if (result.failures.length > 0) {
            toast.error(
              result.failures[0].reason ||
                t("someCartelasFailed", { count: result.failures.length }),
            );
          }
          setBulkReservations((curr) => curr.filter((r) => !confirmedIds.has(r.cartelaId)));
          clear();
          return;
        }

        let confirmed = 0;
        const failedIds = new Set<string>();
        for (const r of bulkReservations) {
          try {
            await singleMutation.mutateAsync({
              sessionId,
              cartelaId: r.cartelaId,
              paymentSource,
            });
            confirmed += 1;
          } catch (err) {
            failedIds.add(r.id);
            toast.error(errorMessage(err, t("registerFailed")));
          }
        }
        if (confirmed > 0) {
          haptics.notification("success");
          toast.success(t("registeredCount", { count: confirmed }));
          setSelectMode(false);
        }
        setBulkReservations((curr) => curr.filter((r) => failedIds.has(r.id)));
        clear();
        return;
      }

      let confirmed = 0;
      const failedIds = new Set<string>();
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
        setSelectMode(false);
      }
      setBulkReservations((curr) => curr.filter((r) => failedIds.has(r.id)));
      clear();
    } catch (err) {
      toast.error(errorMessage(err, t("registerFailed")));
    } finally {
      setIsConfirmingBulk(false);
    }
  }, [
    bulkReservations,
    session.isBigGame,
    session.slotId,
    sessionId,
    paymentSource,
    bulkMutation,
    singleMutation,
    confirmMutation,
    clear,
    t,
  ]);

  const singlePrice = registrationCost({
    count: 1,
    entryFee: session.entryFee,
    category: session.category,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: bonusBalance,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: false,
    tickets: wallet?.bigGameTicketBalance ?? 0,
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

  const walletBalance = wallet?.balance ?? null;
  const remainingBalance = walletBalance != null ? walletBalance - cost.cashCost : null;
  const isBusy =
    reserveMutation.isPending ||
    bulkReserveMutation.isPending ||
    bulkMutation.isPending ||
    singleMutation.isPending;

  return (
    <div className="space-y-1.5">
      <RegistrationToolbar
        walletBalance={walletBalance}
        remainingBalance={remainingBalance}
        bonusBalance={bonusBalance}
        isFreeEntry={Boolean(session.isBonus)}
        canUseTickets={canUseTickets}
        ticketBalance={wallet?.bigGameTicketBalance ?? 0}
        payWithTickets={payWithTickets}
        onPayWithTicketsChange={setPayWithTickets}
        selectMode={selectMode}
        onSelectModeChange={handleSelectModeChange}
        canSelectMore={remaining > 0}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        isShuffled={shuffledIds != null}
        onShuffle={handleShuffle}
        ownedCards={myCartelas}
        onPreviewOwned={setPreviewOwnedCard}
      />

      {!selectMode && remaining > 0 && (
        <p className="px-1 text-[10px] font-semibold text-muted-foreground">{t("tapToPreviewHint")}</p>
      )}

      {remaining <= 0 && (
        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
          Maximum cartelas reached for this session.
        </p>
      )}

      <CartelaPickerGrid
        items={items}
        selectedIds={selectedIds}
        selectMode={selectMode}
        searchQuery={searchQuery}
        shuffledIds={shuffledIds}
        onToggleSelect={toggle}
        onHoldPreview={handleHoldSingle}
        onOwnedPreview={handleOwnedGridTap}
        isLoading={catalogLoading}
        disabled={isBusy || (remaining <= 0 && !items.some((i) => i.state === "heldByMe"))}
      />

      <RegistrationActionDock
        selectMode={selectMode}
        selectedCount={selectedIds.size}
        cost={cost}
        cashBalance={wallet?.balance ?? 0}
        isBusy={isBusy}
        onClear={clear}
        onExitSelectMode={() => handleSelectModeChange(false)}
        onReview={handleReviewBulk}
      />

      {(reservation || previewOwnedCard) && (
        <CartelaReservationSheet
          reservation={reservation}
          ownedCard={previewOwnedCard}
          priceLabel={singlePrice > 0 ? singlePrice.toLocaleString() : null}
          canUseTickets={canUseTickets}
          ticketBalance={wallet?.bigGameTicketBalance ?? 0}
          payWithTickets={payWithTickets}
          onPayWithTicketsChange={setPayWithTickets}
          isConfirming={confirmMutation.isPending || singleMutation.isPending}
          isCancelling={cancelMutation.isPending}
          onConfirm={handleConfirmSingle}
          onCancel={handleCancelSingle}
          onCloseOwned={() => setPreviewOwnedCard(null)}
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
          canUseTickets={canUseTickets}
          ticketBalance={wallet?.bigGameTicketBalance ?? 0}
          payWithTickets={payWithTickets}
          ticketShortfall={bulkCost.ticketShortfall}
          onPayWithTicketsChange={setPayWithTickets}
          isConfirming={isConfirmingBulk}
          onRemoveOne={handleRemoveOneBulk}
          onCancelAll={handleCancelAllBulk}
          onConfirmAll={() => void handleConfirmAllBulk()}
        />
      )}
    </div>
  );
}

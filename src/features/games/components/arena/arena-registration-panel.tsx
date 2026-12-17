"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  CartelaPickerGrid,
  PICKER_BATCH_SIZE,
  RegistrationActionDock,
  RegistrationToolbar,
  affordableCartelaCount,
  canUseBonusCartelas,
  createShuffledDeck,
  nextShuffledDeckWindow,
  registrationCost,
  remainingCartelaSlots,
  sliceShuffledDeckWindow,
  useBulkRegisterMutation,
  useCartelaCatalog,
  useMyCartelas,
  useRegisterCartelaMutation,
  type Cartela,
  type PickerItem,
  type ShuffledDeckState,
} from "@/features/cartelas";
import type { WalletInfo } from "@/features/wallet/wallet.types";
import { useStableCallback } from "@/lib/hooks/use-stable-callback";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import {
  useCancelReservationMutation,
  useConfirmReservationMutation,
  useRegistrationStateQuery,
  useReserveCartelaMutation,
} from "../../games.queries";
import type { CartelaReservationResult, GameSession } from "../../games.types";
import {
  buildPickerItems,
  clearRegistrationDraft,
  readRegistrationDraft,
  useRegistrationSelection,
  writeRegistrationDraft,
} from "../../hooks/use-registration-selection";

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
  /** True during missed-round overlap: enables tighter registration-state reconciliation polling. */
  inMissedOverlap?: boolean;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * Registration picker (mobile `live_game_registration.dart`):
 * - tap a card → single-card sheet (server hold → confirm)
 * - long-press, or the Select toggle → multi-select; the selection is local only
 * - Review → one bulk registration; cards taken meanwhile come back as failures
 */
export const ArenaRegistrationPanel = memo(function ArenaRegistrationPanel({
  session,
  wallet,
  inPlayMode = false,
  inMissedOverlap = false,
}: ArenaRegistrationPanelProps) {
  const t = useTranslations("arena");
  const sessionId = session.id;
  const { requireAuth, isAuthenticated } = useAuth();
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: catalog = [], isLoading: catalogLoading } = useCartelaCatalog();
  const { data: registration } = useRegistrationStateQuery(sessionId, true, inMissedOverlap);

  const bulkMutation = useBulkRegisterMutation();
  const singleMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const confirmMutation = useConfirmReservationMutation();
  const cancelMutation = useCancelReservationMutation();

  const [initialDraft] = useState(() => readRegistrationDraft(sessionId));
  const [selectMode, setSelectMode] = useState(() => initialDraft?.selectMode ?? false);
  const [searchQuery, setSearchQuery] = useState(() => initialDraft?.searchQuery ?? "");
  const [shuffleDeck, setShuffleDeck] = useState<{
    catalogRef: typeof catalog;
    state: ShuffledDeckState;
  } | null>(null);
  const [payWithTickets, setPayWithTickets] = useState(true);
  const [reservation, setReservation] = useState<CartelaReservationResult | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [previewOwnedCard, setPreviewOwnedCard] = useState<Cartela | null>(null);
  /** Card whose single hold request is in flight: instant feedback before the round trip. */
  const [pendingHoldId, setPendingHoldId] = useState<string | null>(null);

  const activeDeck = useMemo<ShuffledDeckState | null>(() => {
    if (catalog.length === 0) return null;
    if (shuffleDeck && shuffleDeck.catalogRef === catalog) return shuffleDeck.state;
    return createShuffledDeck(catalog);
  }, [catalog, shuffleDeck]);

  // Show 300 cartelas at a time; tapping shuffle rotates cleanly to the next 300 other cartelas.
  const shuffledIds = useMemo(
    () => (activeDeck ? sliceShuffledDeckWindow(activeDeck, PICKER_BATCH_SIZE) : null),
    [activeDeck],
  );
  const shuffleStep = activeDeck?.step ?? 0;

  const items = useMemo(
    () => buildPickerItems(catalog, registration, myCartelas),
    [catalog, registration, myCartelas],
  );
  /** id → cartela number, rebuilt only when the catalog / registration changes (not per tap). */
  const numberById = useMemo(() => new Map(items.map((i) => [i.id, i.cartelaNumber])), [items]);
  const ownedCount = useMemo(() => items.filter((i) => i.state === "mine").length, [items]);
  const heldCount = useMemo(() => items.filter((i) => i.state === "heldByMe").length, [items]);
  // Held cards are on their way to being bought: they use up the per-player allowance.
  const remaining = remainingCartelaSlots(
    session.maxCartelasPerPlayer ?? registration?.maxCartelasPerPlayer,
    ownedCount + heldCount,
    {
      category: session.category,
      remainingFreeCartelas: registration?.remainingFreeCartelas,
    },
  );

  const canUseTickets = Boolean(session.isBigGame && (wallet?.bigGameTicketBalance ?? 0) > 0);
  const usingTickets = canUseTickets && payWithTickets;
  const bonusBalance = canUseBonusCartelas(session.category) ? (wallet?.bonusCartelas ?? 0) : 0;
  const affordable = affordableCartelaCount({
    walletBalance: isAuthenticated ? (wallet?.balance ?? null) : null,
    entryFee: session.entryFee,
    category: session.category,
    isFreeGame: Boolean(session.isBonus),
    bonusCartelas: bonusBalance,
    isBigGame: Boolean(session.isBigGame),
    payWithTickets: usingTickets,
    tickets: wallet?.bigGameTicketBalance ?? 0,
  });
  // Mobile `minCartelaSelectionCap`: per-player allowance and what the wallet covers.
  const selectionCap = Math.min(remaining, affordable);
  const { selectedIds, toggle, remove, clear } = useRegistrationSelection(
    items,
    selectionCap,
    initialDraft?.selectedIds,
  );

  useEffect(() => {
    writeRegistrationDraft(sessionId, {
      selectMode,
      searchQuery,
      selectedIds: [...selectedIds],
    });
  }, [sessionId, selectMode, searchQuery, selectedIds]);

  const costFor = (count: number, withTickets: boolean) =>
    registrationCost({
      count,
      entryFee: session.entryFee,
      category: session.category,
      isFreeGame: Boolean(session.isBonus),
      bonusCartelas: bonusBalance,
      isBigGame: Boolean(session.isBigGame),
      payWithTickets: withTickets,
      tickets: wallet?.bigGameTicketBalance ?? 0,
    });
  const cost = costFor(selectedIds.size, usingTickets);
  const paymentSource = usingTickets ? "BIG_GAME_TICKET" : "MONEY_WALLET";

  // Grid callbacks keep one identity for the panel's lifetime: a tap re-renders only
  // the tapped cell, never the whole (virtualized) grid.
  const handleToggle = useStableCallback((id: string) => {
    const outcome = toggle(id);
    if (outcome === "capped") {
      haptics.notification("warning");
      toast.error(selectedIds.size >= remaining ? t("maxCartelasReached") : t("insufficientForMore"));
    }
    return outcome;
  });

  const handleSelectModeChange = useCallback(
    (enabled: boolean) => {
      setSelectMode(enabled);
      if (!enabled) {
        clear();
        setReviewOpen(false);
      }
    },
    [clear],
  );

  const handleLongPressSelect = useStableCallback((item: PickerItem) => {
    if (selectionCap <= 0) return;
    setSelectMode(true);
    if (!selectedIds.has(item.id)) handleToggle(item.id);
  });

  const handleShuffle = useCallback(() => {
    if (catalog.length === 0) return;
    setShuffleDeck((prev) => {
      const base =
        prev && prev.catalogRef === catalog ? prev.state : (activeDeck ?? createShuffledDeck(catalog));
      return {
        catalogRef: catalog,
        state: nextShuffledDeckWindow(base, catalog, PICKER_BATCH_SIZE),
      };
    });
  }, [catalog, activeDeck]);

  const holdSingle = useCallback(
    async (item: PickerItem) => {
      // Re-tapping the card already held here: its sheet is open, never re-reserve.
      if (item.state === "heldByMe" && reservation?.cartelaId === item.id) return;
      if (item.state === "available" && selectionCap <= 0) {
        toast.error(remaining <= 0 ? t("maxCartelasReached") : t("insufficientForMore"));
        return;
      }
      // Feedback on tap, not after the network round trip.
      setPendingHoldId(item.id);
      try {
        const res = await reserveMutation.mutateAsync({
          sessionId,
          slotId: session.slotId,
          cartelaId: item.id,
          cartelaNumber: item.cartelaNumber,
        });
        setPreviewOwnedCard(null);
        setReservation(res);
      } catch (err) {
        haptics.notification("error");
        toast.error(errorMessage(err, t("holdFailed")));
      } finally {
        setPendingHoldId((curr) => (curr === item.id ? null : curr));
      }
    },
    [reservation, selectionCap, remaining, reserveMutation, sessionId, session.slotId, t],
  );

  /** One bulk registration; registered cards leave the selection, failed ones stay. */
  const registerSelected = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setIsRegistering(true);
      let okIds: string[] = [];
      let failed: Array<{ reason?: string }> = [];
      try {
        if (session.slotId) {
          const result = await bulkMutation.mutateAsync({
            sessionId,
            slotId: session.slotId,
            cartelas: ids.map((id) => ({ cartelaId: id, cartelaNumber: numberById.get(id) ?? 0 })),
            paymentSource,
          });
          okIds = result.registered.map((c) => c.cartelaId);
          failed = result.failures;
        } else {
          for (const id of ids) {
            try {
              await singleMutation.mutateAsync({ sessionId, cartelaId: id, paymentSource });
              okIds.push(id);
            } catch (err) {
              failed.push({ reason: errorMessage(err, t("registerFailed")) });
            }
          }
        }
      } catch (err) {
        toast.error(errorMessage(err, t("registerFailed")));
        return;
      } finally {
        setIsRegistering(false);
      }

      remove(okIds);
      if (okIds.length > 0) haptics.notification("success");
      if (failed.length === 0) {
        toast.success(t("registeredCount", { count: okIds.length }));
        clearRegistrationDraft(sessionId);
        setReviewOpen(false);
        setSelectMode(false);
      } else if (okIds.length > 0) {
        toast.warning(t("partialRegistered", { ok: okIds.length, failed: failed.length }));
      } else {
        toast.error(failed[0]?.reason || t("someCartelasFailed", { count: failed.length }));
      }
    },
    [numberById, session.slotId, sessionId, paymentSource, bulkMutation, singleMutation, remove, t],
  );

  // O(selected), not O(catalog): built from the selection, not by filtering every card.
  const reviewItems = useMemo(
    () => [...selectedIds].map((id) => ({ cartelaId: id, cartelaNumber: numberById.get(id) ?? 0 })),
    [selectedIds, numberById],
  );

  const openReview = useCallback(() => {
    if (reviewItems.length === 0) return;
    if (inPlayMode) {
      void registerSelected(reviewItems.map((i) => i.cartelaId));
      return;
    }
    haptics.selection();
    setReservation(null);
    setPreviewOwnedCard(null);
    setReviewOpen(true);
  }, [reviewItems, inPlayMode, registerSelected]);

  const handleHoldSingle = useStableCallback((item: PickerItem) =>
    requireAuth(() => void holdSingle(item), "login"),
  );
  const handleReview = () => requireAuth(openReview, "login");

  const handleOwnedGridTap = useStableCallback((item: PickerItem) => {
    const found = myCartelas.find((c) => c.cartelaId === item.id || c.cartelaNumber === item.cartelaNumber);
    if (found) setPreviewOwnedCard(found);
  });

  const handleConfirmSingle = (reservationId: string) => {
    if (session.isBigGame && reservation && reservation.id === reservationId) {
      singleMutation.mutate(
        { sessionId, slotId: session.slotId, cartelaId: reservation.cartelaId, paymentSource },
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

  const singlePrice = costFor(1, false).cashCost;
  const walletBalance = wallet?.balance ?? null;
  const remainingBalance = walletBalance != null ? walletBalance - cost.cashCost : null;
  const isBusy = reserveMutation.isPending || isRegistering;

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
        canSelectMore={selectionCap > 0}
        onSelectBlocked={() =>
          toast.error(remaining <= 0 ? t("maxCartelasReached") : t("insufficientForMore"))
        }
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        isShuffled={shuffleStep > 0}
        onShuffle={handleShuffle}
        ownedCards={myCartelas}
        onPreviewOwned={setPreviewOwnedCard}
      />

      {!selectMode && selectionCap > 0 && (
        <p className="px-1 text-[10px] font-semibold text-muted-foreground">{t("tapToPreviewHint")}</p>
      )}

      {remaining <= 0 && (
        <p className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
          {t("maxCartelasReached")}
        </p>
      )}

      <CartelaPickerGrid
        items={items}
        selectedIds={selectedIds}
        selectMode={selectMode}
        shuffledIds={shuffledIds}
        searchQuery={searchQuery}
        visibleCount={PICKER_BATCH_SIZE}
        shuffleStep={shuffleStep}
        onToggleSelect={handleToggle}
        onHoldPreview={handleHoldSingle}
        onOwnedPreview={handleOwnedGridTap}
        onLongPressSelect={handleLongPressSelect}
        capReached={selectedIds.size >= selectionCap}
        pendingId={pendingHoldId}
        isLoading={catalogLoading}
        disabled={isBusy || remaining <= 0}
      />

      <RegistrationActionDock
        selectMode={selectMode}
        selectedCount={selectedIds.size}
        maxSelectable={Number.isFinite(selectionCap) ? selectionCap : null}
        cost={cost}
        cashBalance={wallet ? wallet.balance : null}
        isBusy={isBusy}
        onClear={clear}
        onExitSelectMode={() => handleSelectModeChange(false)}
        onReview={handleReview}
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

      {reviewOpen && reviewItems.length > 0 && (
        <BulkCartelaReviewSheet
          sessionId={sessionId}
          items={reviewItems}
          totalCostLabel={
            cost.ticketsUsed > 0
              ? `${cost.ticketsUsed} ${t("tickets")}`
              : formatEtb(cost.cashCost)
          }
          canUseTickets={canUseTickets}
          ticketBalance={wallet?.bigGameTicketBalance ?? 0}
          payWithTickets={payWithTickets}
          ticketShortfall={cost.ticketShortfall}
          onPayWithTicketsChange={setPayWithTickets}
          isConfirming={isRegistering}
          onRemoveOne={(cartelaId) => remove([cartelaId])}
          onClose={() => setReviewOpen(false)}
          onConfirmAll={() => void registerSelected(reviewItems.map((i) => i.cartelaId))}
        />
      )}
    </div>
  );
});

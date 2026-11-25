"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import {
  BulkRegistrationBar,
  CartelaPickerGrid,
  CartelaPreviewModal,
  cartelasApi,
  useCatalogCartelas,
  useMyCartelas,
  useRegisterCartelaMutation,
  type AvailableCartelaItem,
  type RegistrationPaymentSource,
} from "@/features/cartelas";
import { useCashbackConfigQuery } from "@/features/wallet/wallet.queries";
import type { WalletInfo } from "@/features/wallet/wallet.types";
import { getReadableApiError } from "@/lib/http/api-client";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import {
  useCancelReservationMutation,
  useConfirmReservationMutation,
  useGameTimeConfigQuery,
  useRegistrationStateQuery,
  useReserveCartelaMutation,
  useReserveCartelasBulkMutation,
} from "../../games.queries";
import type { CartelaReservationResult, GameSession } from "../../games.types";

const CartelaReservationSheet = dynamic(
  () => import("../cartela-reservation-sheet").then((m) => m.CartelaReservationSheet),
  { ssr: false },
);

interface ArenaRegistrationPanelProps {
  sessionId?: string;
  slotId?: string;
  session: GameSession;
  wallet: WalletInfo | null | undefined;
}

export function ArenaRegistrationPanel({
  sessionId,
  slotId: slotIdProp,
  session,
  wallet,
}: ArenaRegistrationPanelProps) {
  const t = useTranslations();
  const { isAuthenticated, requireAuth } = useAuth();
  const { data: timeConfig } = useGameTimeConfigQuery();
  const { data: cashbackConfig } = useCashbackConfigQuery();
  const { data: myCartelas = [] } = useMyCartelas(sessionId);
  const { data: registrationState } = useRegistrationStateQuery(sessionId, Boolean(sessionId));

  const [searchQuery, setSearchQuery] = useState("");
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const catalogQuery = useCatalogCartelas({
    search: searchQuery,
    shuffleSeed,
    pageSize: 200,
    enabled: true,
  });

  const registerMutation = useRegisterCartelaMutation();
  const reserveMutation = useReserveCartelaMutation();
  const bulkReserveMutation = useReserveCartelasBulkMutation();
  const confirmReservationMutation = useConfirmReservationMutation();
  const cancelReservationMutation = useCancelReservationMutation();

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [paymentSource, setPaymentSource] = useState<RegistrationPaymentSource>("MONEY_WALLET");
  const [activeReservation, setActiveReservation] = useState<CartelaReservationResult | null>(null);
  const activeReservationRef = useRef<CartelaReservationResult | null>(null);
  useEffect(() => {
    activeReservationRef.current = activeReservation;
  }, [activeReservation]);

  // Board preview modal state (anti-scraping GET /cartelas/:cartelaId/board)
  const [previewItem, setPreviewItem] = useState<AvailableCartelaItem | null>(null);
  const [previewMatrix, setPreviewMatrix] = useState<number[][] | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewHoldIdRef = useRef<string | null>(null);

  const resolvedSlotId = slotIdProp || session.gameSlotId || session.slotId || session.gameSlot?.id;
  const holdSeconds = timeConfig?.cartelaHoldSeconds ?? 10;

  // Release any temporary hold when leaving the registration panel
  useEffect(() => {
    return () => {
      const tempHold = previewHoldIdRef.current;
      if (tempHold) {
        previewHoldIdRef.current = null;
        void cancelReservationMutation.mutateAsync({ reservationId: tempHold, sessionId }).catch(() => {});
      }
      const activeHold = activeReservationRef.current;
      if (activeHold?.id) {
        void cancelReservationMutation.mutateAsync({ reservationId: activeHold.id, sessionId }).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Backend `game-category.util.ts:58-62`: ONLY `NORMAL` games allow BONUS_CARTELA payment!
  const category = String(session.category || "NORMAL").toUpperCase();
  const isNormalCategory = category === "NORMAL";
  const canUseBonus = Boolean(wallet && wallet.bonusCartelas > 0 && isNormalCategory);
  const canUseBigTicket = Boolean(wallet && wallet.bigGameTicketBalance > 0 && session.isBigGame);

  // Reset invalid payment source if game category changed
  useEffect(() => {
    if (paymentSource === "BONUS_CARTELA" && !canUseBonus) {
      setPaymentSource("MONEY_WALLET");
    } else if (paymentSource === "BIG_GAME_TICKET" && !canUseBigTicket) {
      setPaymentSource("MONEY_WALLET");
    }
  }, [paymentSource, canUseBonus, canUseBigTicket]);

  // Match owned cartelas by catalog `cartelaId` (NOT GameCartela `id`!)
  const myCartelaIds = useMemo(() => {
    const ids = new Set<string>(registrationState?.myCartelaIds ?? []);
    myCartelas.forEach((c) => {
      if (c.cartelaId) ids.add(c.cartelaId);
    });
    return ids;
  }, [myCartelas, registrationState?.myCartelaIds]);

  const myMatrixByCatalogId = useMemo(() => {
    const map = new Map<string, number[][]>();
    myCartelas.forEach((c) => {
      if (c.cartelaId && c.matrix) map.set(c.cartelaId, c.matrix);
    });
    return map;
  }, [myCartelas]);

  const heldByOthers = useMemo(() => {
    const held = new Set<string>();
    (registrationState?.reservedCartelasSummary ?? []).forEach((r) => {
      if (r.owner === "RESERVED_OTHER") held.add(r.cartelaId);
    });
    (registrationState?.registeredCartelasSummary ?? []).forEach((r) => {
      if (r.owner === "OTHER") held.add(r.cartelaId);
    });
    return held;
  }, [registrationState]);

  const catalogEntries = useMemo(
    () => catalogQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [catalogQuery.data],
  );
  const totalCatalogCount = catalogQuery.data?.pages[0]?.total ?? catalogEntries.length;

  const pickerItems: AvailableCartelaItem[] = useMemo(
    () =>
      catalogEntries.map((c) => ({
        id: c.id,
        cartelaNumber: c.cartelaNumber,
        matrix: myMatrixByCatalogId.get(c.id),
        isOwned: myCartelaIds.has(c.id),
        isHeld: heldByOthers.has(c.id),
      })),
    [catalogEntries, myMatrixByCatalogId, heldByOthers, myCartelaIds],
  );
  const pickerById = useMemo(() => new Map(pickerItems.map((p) => [p.id, p])), [pickerItems]);

  const maxCartelasLimit = useMemo(() => {
    const perPlayer = registrationState?.maxCartelasPerPlayer ?? session.maxCartelasPerPlayer ?? 100;
    const remainingFree = registrationState?.remainingFreeCartelas;
    const remaining = Math.max(0, perPlayer - myCartelaIds.size);
    if (remainingFree != null && session.isBonus) {
      return Math.min(100, remaining, Math.max(0, remainingFree));
    }
    return Math.min(100, remaining || perPlayer);
  }, [
    registrationState?.maxCartelasPerPlayer,
    registrationState?.remainingFreeCartelas,
    session.maxCartelasPerPlayer,
    session.isBonus,
    myCartelaIds.size,
  ]);

  const toggleSelect = useCallback(
    (id: string) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          if (next.size >= maxCartelasLimit) {
            toast.info(`Maximum ${maxCartelasLimit} cartelas allowed.`);
            return prev;
          }
          next.add(id);
        }
        return next;
      });
    },
    [maxCartelasLimit],
  );

  const freeItems = () => pickerItems.filter((c) => !c.isOwned && !c.isHeld);

  const handleQuickPick = (count: number) => {
    const remainingSlots = Math.max(0, maxCartelasLimit - selectedIds.size);
    const additions = freeItems()
      .filter((c) => !selectedIds.has(c.id))
      .slice(0, Math.min(count, remainingSlots))
      .map((c) => c.id);
    setSelectedIds((prev) => new Set([...prev, ...additions]));
  };

  const handleFilterPick = (type: "odds" | "evens" | "random" | "clear") => {
    if (type === "clear") {
      setSelectedIds(new Set());
      return;
    }
    const available = freeItems();
    const limit = Math.min(maxCartelasLimit, type === "random" ? 3 : 5);
    const picked =
      type === "random"
        ? [...available].sort(() => 0.5 - Math.random()).slice(0, limit)
        : available
            .filter((c) => (type === "odds" ? c.cartelaNumber % 2 !== 0 : c.cartelaNumber % 2 === 0))
            .slice(0, limit);
    setSelectedIds(new Set(picked.map((c) => c.id)));
  };

  const closePreview = useCallback(() => {
    setPreviewItem(null);
    setPreviewMatrix(null);
    setPreviewError(null);
    const tempHold = previewHoldIdRef.current;
    if (tempHold) {
      previewHoldIdRef.current = null;
      void cancelReservationMutation.mutateAsync({ reservationId: tempHold, sessionId }).catch(() => {});
    }
  }, [cancelReservationMutation, sessionId]);

  const handlePreviewCartela = async (item: AvailableCartelaItem) => {
    setPreviewItem(item);
    setPreviewError(null);

    if (item.matrix) {
      setPreviewMatrix(item.matrix);
      setPreviewLoading(false);
      return;
    }

    if (!isAuthenticated) {
      setPreviewMatrix(null);
      setPreviewError("Sign in to preview cartela board numbers.");
      return;
    }

    setPreviewLoading(true);
    setPreviewMatrix(null);
    try {
      // If unowned, acquire a short hold first so backend anti-scraping board endpoint authorizes access
      if (!item.isOwned && (sessionId || resolvedSlotId)) {
        const res = await reserveMutation.mutateAsync({
          sessionId,
          slotId: resolvedSlotId,
          cartelaId: item.id,
          preserveOtherReservations: true,
        });
        previewHoldIdRef.current = res.id;
      }
      const matrix = await cartelasApi.getCartelaBoard(item.id, sessionId);
      setPreviewMatrix(matrix);
    } catch (err) {
      setPreviewError(getReadableApiError(err, "Could not load cartela board numbers."));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleQuickReserveSingle = async (cartelaId: string, cartelaNumber: number) => {
    if (!isAuthenticated) {
      requireAuth(() => {
        const msg = "Signed in! Tap any card to hold it.";
        toast.info(msg);
      }, "guest_prompt");
      return;
    }
    try {
      const res = await reserveMutation.mutateAsync({
        sessionId,
        slotId: resolvedSlotId,
        cartelaId,
      });
      setActiveReservation({ ...res, cartelaNumber: res.cartelaNumber ?? cartelaNumber });
      haptics.selection();
    } catch (err) {
      toast.error(getReadableApiError(err, "Could not hold cartela"));
    }
  };

  const handleRegisterSelected = async () => {
    if (selectedIds.size === 0) return;
    if (!isAuthenticated) {
      requireAuth(() => {
        const msg = "Signed in! Review and confirm your cartela purchase.";
        toast.info(msg);
      }, "guest_prompt");
      return;
    }
    const ids = Array.from(selectedIds);
    try {
      // For multi-select, reserve bulk first if supported, then register atomically
      if (ids.length > 1 && (sessionId || resolvedSlotId)) {
        await bulkReserveMutation
          .mutateAsync({ sessionId, slotId: resolvedSlotId, cartelaIds: ids })
          .catch(() => {});
      }

      const result = await registerMutation.mutateAsync({
        sessionId,
        slotId: resolvedSlotId,
        cartelas: ids.map((id) => ({
          cartelaId: id,
          cartelaNumber: pickerById.get(id)?.cartelaNumber ?? 1,
        })),
        cartelaIds: ids,
        paymentSource,
      });

      const okCount = result.registeredCount;
      const failCount = result.failures?.length ?? 0;

      if (okCount > 0 && failCount === 0) {
        haptics.notification("success");
        toast.success(`Registered ${okCount} cartela(s)!`);
        setSelectedIds(new Set());
      } else if (okCount > 0 && failCount > 0) {
        haptics.notification("warning");
        const failedNums = (result.failures ?? [])
          .map((f) => (f.cartelaNumber ? `#${f.cartelaNumber}` : null))
          .filter(Boolean)
          .join(", ");
        toast.warning(
          `Registered ${okCount} cartela(s); ${failCount} unavailable${failedNums ? ` (${failedNums})` : ""}.`,
        );
        setSelectedIds(new Set());
      } else {
        haptics.notification("error");
        toast.error(result.failures?.[0]?.reason || "Selected cartelas could not be registered.");
      }
    } catch (err) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to register cartelas"));
    }
  };

  const singleSelected =
    selectedIds.size === 1 ? pickerById.get(Array.from(selectedIds)[0]) : undefined;

  const nextCashbackTier = useMemo(() => {
    if (!cashbackConfig?.enabled || !cashbackConfig.tiers.length || paymentSource !== "MONEY_WALLET") {
      return null;
    }
    const currentTotal = myCartelaIds.size + selectedIds.size;
    const sorted = [...cashbackConfig.tiers].sort(
      (a, b) => a.minCartelasInSession - b.minCartelasInSession,
    );
    return sorted.find((tier) => tier.minCartelasInSession > currentTotal) ?? sorted[sorted.length - 1];
  }, [cashbackConfig, paymentSource, myCartelaIds.size, selectedIds.size]);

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

      {nextCashbackTier && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              Cashback: Register {nextCashbackTier.minCartelasInSession}+ cards → earn{" "}
              {nextCashbackTier.rewardEtb} {CURRENCY}
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black tabular-nums">
            {myCartelaIds.size + selectedIds.size}/{nextCashbackTier.minCartelasInSession}
          </span>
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
                toast.success(t("buySuccess"));
              })
              .catch((err) => {
                toast.error(getReadableApiError(err, "Confirmation failed"));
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
        maxCartelas={maxCartelasLimit}
        onQuickPick={handleQuickPick}
        onFilterPick={handleFilterPick}
        onRegister={() => void handleRegisterSelected()}
        isRegistering={registerMutation.isPending || bulkReserveMutation.isPending}
      />

      <CartelaPickerGrid
        cartelas={pickerItems}
        totalCount={totalCatalogCount}
        selectedIds={selectedIds}
        onToggleSelect={toggleSelect}
        onPreview={(item) => void handlePreviewCartela(item)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onShuffle={() => setShuffleSeed((s) => s + 1)}
        hasMore={Boolean(catalogQuery.hasNextPage)}
        isFetchingMore={catalogQuery.isFetchingNextPage}
        onLoadMore={() => void catalogQuery.fetchNextPage()}
        isLoading={catalogQuery.isLoading}
        isError={catalogQuery.isError}
        onRetry={() => void catalogQuery.refetch()}
      />

      {singleSelected && !activeReservation && (
        <button
          type="button"
          onClick={() => void handleQuickReserveSingle(singleSelected.id, singleSelected.cartelaNumber)}
          disabled={reserveMutation.isPending}
          className="w-full rounded-2xl border border-amber-500/40 bg-amber-500/10 py-2.5 text-xs font-black text-amber-600 dark:text-amber-300"
        >
          ⏱ Hold Single Card #{singleSelected.cartelaNumber} for {holdSeconds}s
        </button>
      )}

      <CartelaPreviewModal
        isOpen={Boolean(previewItem)}
        onClose={closePreview}
        cartelaNumber={previewItem?.cartelaNumber ?? null}
        matrix={previewMatrix}
        isLoading={previewLoading}
        error={previewError}
        isSelected={previewItem ? selectedIds.has(previewItem.id) : false}
        onConfirmSelect={
          previewItem && !previewItem.isOwned && !previewItem.isHeld
            ? () => toggleSelect(previewItem.id)
            : undefined
        }
      />
    </div>
  );
}

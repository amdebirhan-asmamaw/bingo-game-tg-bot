"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getLocalNotificationPreferences } from "@/features/notifications/notification-preferences";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { liveStaleTime } from "@/lib/tanstack-query/live-stale-time";
import { normalizeWallet, walletApi } from "./wallet.api";
import { walletStorage } from "./wallet-storage";
import type { CreateDepositDto, CreateWithdrawalDto, WalletInfo } from "./wallet.types";

export const walletKeys = {
  all: ["wallet"] as const,
  balance: () => [...walletKeys.all, "balance"] as const,
  transactionsAll: () => [...walletKeys.all, "transactions"] as const,
  transactions: (page = 1, pageSize = 25) =>
    [...walletKeys.transactionsAll(), page, pageSize] as const,
  depositsAll: () => [...walletKeys.all, "deposits"] as const,
  deposits: (page = 1, pageSize = 20) => [...walletKeys.depositsAll(), page, pageSize] as const,
  withdrawalsAll: () => [...walletKeys.all, "withdrawals"] as const,
  withdrawals: (page = 1, pageSize = 20) =>
    [...walletKeys.withdrawalsAll(), page, pageSize] as const,
  depositConfig: () => [...walletKeys.all, "deposit-config"] as const,
  cashbackConfig: () => [...walletKeys.all, "cashback-config"] as const,
};

function useIsWalletEnabled(): boolean {
  const { data: session, status } = useSession();
  return (
    status === "authenticated" &&
    Boolean(session?.authenticated) &&
    !session?.error
  );
}

export function invalidateWalletBalance(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
  void queryClient.invalidateQueries({ queryKey: walletKeys.transactionsAll() });
}

/**
 * Mount once (app shell). Keeps wallet/deposit/withdrawal caches in sync with
 * realtime events so individual screens don't each register socket listeners.
 */
export function WalletRealtimeSync(): null {
  const t = useTranslations();
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const isEnabled = useIsWalletEnabled();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isEnabled) return;

    const onWalletUpdated = (raw: unknown) => {
      // The event carries the full wallet object: apply it instantly, then reconcile.
      const payload = Array.isArray(raw) ? raw[0] : raw;
      if (payload && typeof payload === "object") {
        const record = payload as Record<string, unknown>;
        if ("balance" in record) {
          // The payload IS the fresh wallet: no balance refetch, just the transaction list.
          queryClient.setQueryData<WalletInfo>(walletKeys.balance(), normalizeWallet(record));
          void queryClient.invalidateQueries({ queryKey: walletKeys.transactionsAll() });
          return;
        }
      }
      invalidateWalletBalance(queryClient);
    };
    const onDepositUpdated = (raw: unknown) => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
      const payload = (Array.isArray(raw) ? raw[0] : raw) as {
        status?: string;
        message?: string;
        rejectionReason?: string;
      } | null;
      const status = typeof payload?.status === "string" ? payload.status.toUpperCase() : "";
      if (
        userId &&
        (status === "APPROVED" || status === "COMPLETED" || status === "REJECTED")
      ) {
        walletStorage.clearPendingAttempt(userId);
      }
      if (getLocalNotificationPreferences().depositStatusAlert) {
        if (status === "APPROVED" || status === "COMPLETED") {
          const msg = payload?.message || t("toastDepositApproved");
          toast.success(msg);
        } else if (status === "REJECTED") {
          const msg =
            payload?.rejectionReason || payload?.message || t("toastDepositRejected");
          toast.error(msg);
        }
      }
    };
    const onWithdrawalUpdated = (raw: unknown) => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawalsAll() });
      const payload = (Array.isArray(raw) ? raw[0] : raw) as {
        status?: string;
        message?: string;
      } | null;
      const status = typeof payload?.status === "string" ? payload.status.toUpperCase() : "";
      if (getLocalNotificationPreferences().withdrawalStatusAlert) {
        if (status === "PAID" || status === "APPROVED" || status === "COMPLETED") {
          const msg = payload?.message || t("toastWithdrawalApproved");
          toast.success(msg);
        } else if (status === "REJECTED" || status === "FAILED" || status === "REFUNDED") {
          const msg = payload?.message || t("toastWithdrawalRejected");
          toast.error(msg);
        }
      }
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.WALLET_UPDATED, onWalletUpdated),
      socketService.on(SOCKET_EVENTS.WALLET_REGISTRATION_CASHBACK, () =>
        invalidateWalletBalance(queryClient),
      ),
      socketService.on(SOCKET_EVENTS.DEPOSIT_UPDATED, onDepositUpdated),
      socketService.on(SOCKET_EVENTS.WITHDRAWAL_UPDATED, onWithdrawalUpdated),
      // Reconnect resync: handled once for the whole app by `ReconnectResync`.
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [isEnabled, queryClient, t, userId]);

  return null;
}

export function useWalletQuery() {
  const isEnabled = useIsWalletEnabled();
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: walletKeys.balance(),
    queryFn: () => walletApi.getWallet(),
    enabled: isEnabled,
    staleTime: liveStaleTime(isSocketConnected, 5000),
  });
}

export function useTransactionsQuery(page = 1, pageSize = 25) {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.transactions(page, pageSize),
    queryFn: () => walletApi.getTransactions(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useMyDepositsQuery(page = 1, pageSize = 20) {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.deposits(page, pageSize),
    queryFn: () => walletApi.getMyDeposits(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useMyWithdrawalsQuery(page = 1, pageSize = 20) {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.withdrawals(page, pageSize),
    queryFn: () => walletApi.getMyWithdrawals(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useDepositConfigQuery() {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.depositConfig(),
    queryFn: () => walletApi.getDepositConfig(),
    enabled: isEnabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useCashbackConfigQuery() {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.cashbackConfig(),
    queryFn: () => walletApi.getRegistrationCashbackConfig(),
    enabled: isEnabled,
    staleTime: 1000 * 60 * 5,
  });
}

export function useCreateDepositMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input: CreateDepositDto | { payload: CreateDepositDto; idempotencyKey?: string },
    ) =>
      "payload" in input
        ? walletApi.createDeposit(input.payload, input.idempotencyKey)
        : walletApi.createDeposit(input),
    onSuccess: () => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
    },
  });
}

export function useCreateWithdrawalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input: CreateWithdrawalDto | { payload: CreateWithdrawalDto; idempotencyKey?: string },
    ) =>
      "payload" in input
        ? walletApi.createWithdrawal(input.payload, input.idempotencyKey)
        : walletApi.createWithdrawal(input),
    onSuccess: () => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawalsAll() });
    },
  });
}

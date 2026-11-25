"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS, type RegistrationCashbackPayload } from "@/lib/socket/socket-events";
import { normalizeWallet, walletApi } from "./wallet.api";
import type { CreateDepositDto, CreateWithdrawalDto, WalletInfo } from "./wallet.types";

export interface DepositRealtimeUpdate {
  id?: string;
  status?: string;
  transactionRef?: string;
  rejectionReason?: string | null;
  receivedAt: number;
}

export interface WithdrawalRealtimeUpdate {
  id?: string;
  status?: string;
  adminNote?: string | null;
  receivedAt: number;
}

type CashbackListener = (payload: RegistrationCashbackPayload) => void;
const cashbackListeners = new Set<CashbackListener>();

export function subscribeRegistrationCashback(listener: CashbackListener): () => void {
  cashbackListeners.add(listener);
  return () => {
    cashbackListeners.delete(listener);
  };
}

function emitRegistrationCashback(payload: RegistrationCashbackPayload): void {
  for (const listener of cashbackListeners) {
    listener(payload);
  }
}

const recentDepositUpdates = new Map<string, DepositRealtimeUpdate>();
const recentWithdrawalUpdates = new Map<string, WithdrawalRealtimeUpdate>();
const ENTITY_CACHE_MAX = 30;

function rememberEntity<T>(map: Map<string, T>, key: string | undefined, value: T): void {
  if (!key) return;
  map.set(key, value);
  if (map.size > ENTITY_CACHE_MAX) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

export function getRecentDepositUpdate(idOrRef: string): DepositRealtimeUpdate | null {
  return recentDepositUpdates.get(idOrRef) ?? null;
}

export function getRecentWithdrawalUpdate(id: string): WithdrawalRealtimeUpdate | null {
  return recentWithdrawalUpdates.get(id) ?? null;
}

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
  return status === "authenticated" && Boolean(session?.authenticated);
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
          queryClient.setQueryData<WalletInfo>(walletKeys.balance(), normalizeWallet(record));
        }
      }
      invalidateWalletBalance(queryClient);
    };
    const onDepositUpdated = (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null;
      if (payload && typeof payload === "object" && typeof payload.status === "string") {
        const entry: DepositRealtimeUpdate = {
          id: typeof payload.id === "string" ? payload.id : undefined,
          status: payload.status,
          transactionRef:
            typeof payload.transactionRef === "string" ? payload.transactionRef : undefined,
          rejectionReason:
            typeof payload.rejectionReason === "string" ? payload.rejectionReason : null,
          receivedAt: Date.now(),
        };
        rememberEntity(recentDepositUpdates, entry.id, entry);
        rememberEntity(recentDepositUpdates, entry.transactionRef, entry);
      }
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
    };
    const onWithdrawalUpdated = (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null;
      if (payload && typeof payload === "object" && typeof payload.status === "string") {
        const entry: WithdrawalRealtimeUpdate = {
          id: typeof payload.id === "string" ? payload.id : undefined,
          status: payload.status,
          adminNote: typeof payload.adminNote === "string" ? payload.adminNote : null,
          receivedAt: Date.now(),
        };
        rememberEntity(recentWithdrawalUpdates, entry.id, entry);
      }
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawalsAll() });
    };
    const onRegistrationCashback = (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null;
      if (payload && typeof payload === "object") {
        const rewardEtb = String(payload.rewardEtb ?? payload.amount ?? "").trim();
        if (rewardEtb) {
          emitRegistrationCashback({
            gameSessionId:
              typeof payload.gameSessionId === "string" ? payload.gameSessionId : undefined,
            cartelaCount:
              typeof payload.cartelaCount === "number" ? payload.cartelaCount : undefined,
            tierMinCartelas:
              typeof payload.tierMinCartelas === "number" ? payload.tierMinCartelas : undefined,
            amount: rewardEtb,
            rewardEtb,
            balance:
              typeof payload.balance === "string" || typeof payload.balance === "number"
                ? payload.balance
                : undefined,
            transactionId:
              typeof payload.transactionId === "string" ? payload.transactionId : undefined,
          });
        }
      }
      invalidateWalletBalance(queryClient);
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.WALLET_UPDATED, onWalletUpdated),
      socketService.on(SOCKET_EVENTS.WALLET_REGISTRATION_CASHBACK, onRegistrationCashback),
      socketService.on(SOCKET_EVENTS.DEPOSIT_UPDATED, onDepositUpdated),
      socketService.on(SOCKET_EVENTS.WITHDRAWAL_UPDATED, onWithdrawalUpdated),
      // Events may have been missed while offline: resync the whole wallet.
      socketService.onReconnect(() => {
        void queryClient.invalidateQueries({ queryKey: walletKeys.all });
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [isEnabled, queryClient]);

  return null;
}

export function useWalletQuery() {
  const isEnabled = useIsWalletEnabled();
  return useQuery({
    queryKey: walletKeys.balance(),
    queryFn: () => walletApi.getWallet(),
    enabled: isEnabled,
    staleTime: 5000,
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
    staleTime: 1000 * 60 * 10,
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
    mutationFn: (payload: CreateDepositDto) => walletApi.createDeposit(payload),
    onSuccess: () => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
    },
  });
}

export function useCreateWithdrawalMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateWithdrawalDto) => walletApi.createWithdrawal(payload),
    onSuccess: () => {
      invalidateWalletBalance(queryClient);
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawalsAll() });
    },
  });
}

"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { walletApi } from "./wallet.api";
import type { CreateDepositDto, CreateWithdrawalDto } from "./wallet.types";

export const walletKeys = {
  all: ["wallet"] as const,
  balance: () => [...walletKeys.all, "balance"] as const,
  transactions: (page = 1) => [...walletKeys.all, "transactions", page] as const,
  deposits: (page = 1) => [...walletKeys.all, "deposits", page] as const,
  withdrawals: (page = 1) => [...walletKeys.all, "withdrawals", page] as const,
  depositConfig: () => [...walletKeys.all, "deposit-config"] as const,
  cashbackConfig: () => [...walletKeys.all, "cashback-config"] as const,
};

export function useWalletQuery() {
  const { data: session, status } = useSession();
  const isEnabled = status === "authenticated" && Boolean(session?.authenticated);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isEnabled) return;

    const refreshWallet = () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
      void queryClient.invalidateQueries({ queryKey: walletKeys.transactions(1) });
    };

    const refreshDeposits = () => {
      refreshWallet();
      void queryClient.invalidateQueries({ queryKey: walletKeys.deposits(1) });
    };

    const refreshWithdrawals = () => {
      refreshWallet();
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawals(1) });
    };

    const unsubWallet = socketService.on(SOCKET_EVENTS.WALLET_UPDATED, refreshWallet);
    const unsubCashback = socketService.on(
      SOCKET_EVENTS.WALLET_REGISTRATION_CASHBACK,
      refreshWallet,
    );
    const unsubDeposit = socketService.on(SOCKET_EVENTS.DEPOSIT_UPDATED, refreshDeposits);
    const unsubWithdraw = socketService.on(
      SOCKET_EVENTS.WITHDRAWAL_UPDATED,
      refreshWithdrawals,
    );

    return () => {
      unsubWallet();
      unsubCashback();
      unsubDeposit();
      unsubWithdraw();
    };
  }, [isEnabled, queryClient]);

  return useQuery({
    queryKey: walletKeys.balance(),
    queryFn: () => walletApi.getWallet(),
    enabled: isEnabled,
    staleTime: 5000,
  });
}

export function useTransactionsQuery(page = 1, pageSize = 25) {
  const { data: session, status } = useSession();
  const isEnabled = status === "authenticated" && Boolean(session?.authenticated);

  return useQuery({
    queryKey: walletKeys.transactions(page),
    queryFn: () => walletApi.getTransactions(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useMyDepositsQuery(page = 1, pageSize = 20) {
  const { data: session, status } = useSession();
  const isEnabled = status === "authenticated" && Boolean(session?.authenticated);

  return useQuery({
    queryKey: walletKeys.deposits(page),
    queryFn: () => walletApi.getMyDeposits(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useMyWithdrawalsQuery(page = 1, pageSize = 20) {
  const { data: session, status } = useSession();
  const isEnabled = status === "authenticated" && Boolean(session?.authenticated);

  return useQuery({
    queryKey: walletKeys.withdrawals(page),
    queryFn: () => walletApi.getMyWithdrawals(page, pageSize),
    enabled: isEnabled,
    staleTime: 10_000,
  });
}

export function useDepositConfigQuery() {
  return useQuery({
    queryKey: walletKeys.depositConfig(),
    queryFn: () => walletApi.getDepositConfig(),
    staleTime: 1000 * 60 * 10,
  });
}

export function useCashbackConfigQuery() {
  return useQuery({
    queryKey: walletKeys.cashbackConfig(),
    queryFn: () => walletApi.getRegistrationCashbackConfig(),
    staleTime: 1000 * 60 * 5,
  });
}

export function useCreateDepositMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateDepositDto) => walletApi.createDeposit(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
      void queryClient.invalidateQueries({ queryKey: walletKeys.transactions(1) });
      void queryClient.invalidateQueries({ queryKey: walletKeys.deposits(1) });
    },
  });
}

export function useCreateWithdrawalMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateWithdrawalDto) => walletApi.createWithdrawal(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
      void queryClient.invalidateQueries({ queryKey: walletKeys.transactions(1) });
      void queryClient.invalidateQueries({ queryKey: walletKeys.withdrawals(1) });
    },
  });
}

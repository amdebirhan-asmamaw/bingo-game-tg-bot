import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { walletApi } from "./wallet.api";
import { CreateDepositDto, CreateWithdrawalDto } from "./wallet.types";
import { tokenStorage } from "@/lib/auth/token-storage";

export const walletKeys = {
  all: ["wallet"] as const,
  balance: () => [...walletKeys.all, "balance"] as const,
  transactions: () => [...walletKeys.all, "transactions"] as const,
  depositConfig: () => [...walletKeys.all, "deposit-config"] as const,
};

export function useWalletQuery() {
  const token = tokenStorage.getAccessToken();

  return useQuery({
    queryKey: walletKeys.balance(),
    queryFn: () => walletApi.getWallet(),
    enabled: Boolean(token),
    staleTime: 5000,
  });
}

export function useTransactionsQuery() {
  const token = tokenStorage.getAccessToken();

  return useQuery({
    queryKey: walletKeys.transactions(),
    queryFn: () => walletApi.getTransactions(),
    enabled: Boolean(token),
    staleTime: 10000,
  });
}

export function useDepositConfigQuery() {
  return useQuery({
    queryKey: walletKeys.depositConfig(),
    queryFn: () => walletApi.getDepositConfig(),
    staleTime: 1000 * 60 * 10,
  });
}

export function useCreateDepositMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateDepositDto) => walletApi.createDeposit(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
      queryClient.invalidateQueries({ queryKey: walletKeys.transactions() });
    },
  });
}

export function useCreateWithdrawalMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateWithdrawalDto) => walletApi.createWithdrawal(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: walletKeys.balance() });
      queryClient.invalidateQueries({ queryKey: walletKeys.transactions() });
    },
  });
}

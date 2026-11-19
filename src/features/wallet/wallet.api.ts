import { apiClient } from "@/lib/http/api-client";
import {
  WalletBalance,
  WalletTransaction,
  DepositConfigRequest,
  CreateDepositDto,
  CreateWithdrawalDto,
} from "./wallet.types";

export const walletApi = {
  async getWallet(): Promise<WalletBalance> {
    const { data } = await apiClient.get<WalletBalance>("/wallet/me");
    return data;
  },

  async getTransactions(): Promise<WalletTransaction[]> {
    const { data } = await apiClient.get<WalletTransaction[]>("/wallet/transactions/me");
    return data;
  },

  async getDepositConfig(): Promise<DepositConfigRequest[]> {
    const { data } = await apiClient.get<DepositConfigRequest[]>("/deposits/config");
    return data;
  },

  async createDeposit(payload: CreateDepositDto): Promise<{ success: boolean; message: string }> {
    const { data } = await apiClient.post<{ success: boolean; message: string }>("/deposits", payload);
    return data;
  },

  async createWithdrawal(payload: CreateWithdrawalDto): Promise<{ success: boolean; message: string }> {
    const { data } = await apiClient.post<{ success: boolean; message: string }>("/withdrawals", payload);
    return data;
  },
};

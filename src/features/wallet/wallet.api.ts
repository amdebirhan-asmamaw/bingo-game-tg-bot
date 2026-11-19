import { apiClient } from "@/lib/http/api-client";
import type { PaginatedResponse } from "@/types/pagination.types";
import type {
  CheckDepositRefResponse,
  CreateDepositDto,
  CreateWithdrawalDto,
  DepositConfigResponse,
  DepositRecord,
  PaymentProvider,
  PendingDepositVerificationResponse,
  RegistrationCashbackConfig,
  WalletInfo,
  WalletTransaction,
  WithdrawalRecord,
} from "./wallet.types";

interface RawWalletResponse {
  id?: string;
  userId?: string;
  balance?: string | number;
  lockedBalance?: string | number;
  totalBalance?: string | number;
  bonusCartelas?: number;
  isFirstTimePlayer?: boolean;
  bigGameTicketBalance?: number;
  bigGameTicketSlotId?: string | null;
  bigGameName?: string | null;
  updatedAt?: string;
}

function normalizeWallet(raw: RawWalletResponse): WalletInfo {
  const balance = Number(raw?.balance ?? 0);
  const lockedBalance = Number(raw?.lockedBalance ?? 0);
  return {
    id: raw?.id || "",
    userId: raw?.userId,
    balance,
    lockedBalance,
    totalBalance: Number(raw?.totalBalance ?? balance + lockedBalance),
    bonusCartelas: Number(raw?.bonusCartelas ?? 0),
    isFirstTimePlayer: raw?.isFirstTimePlayer,
    bigGameTicketBalance: Number(raw?.bigGameTicketBalance ?? 0),
    bigGameTicketSlotId: raw?.bigGameTicketSlotId ?? null,
    bigGameName: raw?.bigGameName ?? null,
    updatedAt: raw?.updatedAt,
  };
}

interface RawWalletTransaction {
  id: string;
  type: string;
  amount: string | number;
  balanceBefore?: string | number;
  balanceAfter?: string | number;
  status?: string;
  provider?: PaymentProvider;
  referenceNumber?: string;
  description?: string;
  createdAt: string;
}

function normalizeTransaction(raw: RawWalletTransaction): WalletTransaction {
  return {
    id: raw.id,
    type: raw.type,
    amount: Number(raw.amount ?? 0),
    balanceBefore: raw.balanceBefore !== undefined ? Number(raw.balanceBefore) : undefined,
    balanceAfter: raw.balanceAfter !== undefined ? Number(raw.balanceAfter) : undefined,
    status: raw.status,
    provider: raw.provider,
    referenceNumber: raw.referenceNumber,
    description: raw.description,
    createdAt: raw.createdAt,
  };
}

export const walletApi = {
  async getWallet(): Promise<WalletInfo> {
    const { data } = await apiClient.get<RawWalletResponse>("/wallet/me");
    return normalizeWallet(data || {});
  },

  async getTransactions(page = 1, pageSize = 25): Promise<PaginatedResponse<WalletTransaction>> {
    const { data } = await apiClient.get<
      PaginatedResponse<RawWalletTransaction> | RawWalletTransaction[]
    >("/wallet/transactions/me", {
      params: { page, pageSize },
      headers: { "x-paginated": "true" },
    });

    if (Array.isArray(data)) {
      return {
        items: data.map(normalizeTransaction),
        pagination: { page, pageSize, total: data.length, totalPages: 1 },
      };
    }

    const items = (data?.items ?? []).map(normalizeTransaction);
    return {
      items,
      pagination: data?.pagination ?? {
        page,
        pageSize,
        total: items.length,
        totalPages: 1,
      },
    };
  },

  async getDepositConfig(): Promise<DepositConfigResponse> {
    const { data } = await apiClient.get<DepositConfigResponse | unknown[]>("/deposits/config");
    if (Array.isArray(data)) {
      return { providers: [] };
    }
    return {
      providers: Array.isArray(data?.providers) ? data.providers : [],
      telebirr: data?.telebirr,
    };
  },

  async checkDepositRef(
    provider: PaymentProvider,
    transactionRef: string,
  ): Promise<CheckDepositRefResponse> {
    const { data } = await apiClient.post<CheckDepositRefResponse>("/deposits/check-ref", {
      provider,
      transactionRef: transactionRef.trim(),
    });
    return data || { exists: false };
  },

  async createDeposit(
    payload: CreateDepositDto,
  ): Promise<DepositRecord | PendingDepositVerificationResponse | { message?: string }> {
    const { data } = await apiClient.post<
      DepositRecord | PendingDepositVerificationResponse | { message?: string }
    >("/deposits", {
      provider: payload.provider,
      amount: String(payload.amount).trim(),
      transactionRef: payload.transactionRef.trim(),
      ...(payload.receiptParseStatus
        ? { receiptParseStatus: payload.receiptParseStatus }
        : {}),
    });
    return data;
  },

  async getActiveVerificationAttempt(
    provider: PaymentProvider,
    transactionRef: string,
  ): Promise<PendingDepositVerificationResponse | null> {
    const { data } = await apiClient.get<PendingDepositVerificationResponse | null>(
      "/deposits/verification-attempts/active",
      {
        params: { provider, transactionRef: transactionRef.trim() },
      },
    );
    return data || null;
  },

  async checkVerificationAttempt(
    attemptId: string,
  ): Promise<
    DepositRecord | PendingDepositVerificationResponse | { status?: string; message?: string }
  > {
    const { data } = await apiClient.post<
      DepositRecord | PendingDepositVerificationResponse | { status?: string; message?: string }
    >(`/deposits/verification-attempts/${encodeURIComponent(attemptId)}/check`, {});
    return data;
  },

  async getMyDeposits(page = 1, pageSize = 20): Promise<PaginatedResponse<DepositRecord>> {
    const { data } = await apiClient.get<PaginatedResponse<DepositRecord> | DepositRecord[]>(
      "/deposits/me",
      {
        params: { page, pageSize },
        headers: { "x-paginated": "true" },
      },
    );

    if (Array.isArray(data)) {
      return {
        items: data,
        pagination: { page, pageSize, total: data.length, totalPages: 1 },
      };
    }

    return (
      data || {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      }
    );
  },

  async createWithdrawal(
    payload: CreateWithdrawalDto,
  ): Promise<WithdrawalRecord & { message?: string }> {
    const body: CreateWithdrawalDto = {
      provider: payload.provider,
      amount: String(payload.amount).trim(),
      password: payload.password,
      ...(payload.provider === "TELEBIRR" && payload.receiverPhone
        ? { receiverPhone: payload.receiverPhone.trim() }
        : {}),
      ...(payload.provider === "CBE" && payload.receiverAccount
        ? { receiverAccount: payload.receiverAccount.trim() }
        : {}),
    };
    const { data } = await apiClient.post<WithdrawalRecord & { message?: string }>(
      "/withdrawals",
      body,
    );
    return data;
  },

  async getMyWithdrawals(
    page = 1,
    pageSize = 20,
  ): Promise<PaginatedResponse<WithdrawalRecord>> {
    const { data } = await apiClient.get<
      PaginatedResponse<WithdrawalRecord> | WithdrawalRecord[]
    >("/withdrawals/me", {
      params: { page, pageSize },
      headers: { "x-paginated": "true" },
    });

    if (Array.isArray(data)) {
      return {
        items: data,
        pagination: { page, pageSize, total: data.length, totalPages: 1 },
      };
    }

    return (
      data || {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      }
    );
  },

  async getRegistrationCashbackConfig(): Promise<RegistrationCashbackConfig | null> {
    try {
      const { data } = await apiClient.get<RegistrationCashbackConfig>(
        "/games/registration-cashback-config",
      );
      return data || null;
    } catch {
      return null;
    }
  },
};

import { apiClient } from "@/lib/http/api-client";
import type { PaginatedResponse } from "@/types/pagination.types";
import {
  isPaymentProvider,
  type CheckDepositRefResponse,
  type CreateDepositDto,
  type CreateDepositResult,
  type CreateWithdrawalDto,
  type DepositApprovalMode,
  type DepositConfigResponse,
  type DepositProviderConfig,
  type DepositRecord,
  type PaymentProvider,
  type PendingDepositVerificationResponse,
  type RegistrationCashbackConfig,
  type TelebirrDepositConfig,
  type WalletInfo,
  type WalletTransaction,
  type WithdrawalRecord,
} from "./wallet.types";

const DEFAULT_TELEBIRR_RECEIPT_BASE_URL = "https://transactioninfo.ethiotelecom.et/receipt";
/** Slightly above BFF upstream timeouts (65s/50s) so the browser receives structured 504s. */
const DEPOSIT_CREATE_TIMEOUT_MS = 70_000;
const DEPOSIT_CHECK_TIMEOUT_MS = 55_000;

export function createIdempotencyKey(prefix: string): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toStr(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

interface RawWalletResponse {
  id?: string;
  userId?: string;
  balance?: string | number;
  lockedBalance?: string | number;
  totalBalance?: string | number;
  bonusCartelaBalance?: number;
  /** Legacy alias some socket payloads still use. */
  bonusCartelas?: number;
  isFirstTimePlayer?: boolean;
  bigGameTicketBalance?: number;
  bigGameTicketSlotId?: string | null;
  bigGameName?: string | null;
  updatedAt?: string;
}

export function normalizeWallet(raw: RawWalletResponse): WalletInfo {
  const balance = toNumber(raw?.balance);
  const lockedBalance = toNumber(raw?.lockedBalance);
  // Sum in cents to avoid float drift (mirrors mobile wallet_balance_math).
  const computedTotal = (Math.round(balance * 100) + Math.round(lockedBalance * 100)) / 100;
  return {
    id: raw?.id || "",
    userId: raw?.userId,
    balance,
    lockedBalance,
    totalBalance: raw?.totalBalance != null ? toNumber(raw.totalBalance, computedTotal) : computedTotal,
    bonusCartelas: toNumber(raw?.bonusCartelaBalance ?? raw?.bonusCartelas),
    isFirstTimePlayer: raw?.isFirstTimePlayer,
    bigGameTicketBalance: toNumber(raw?.bigGameTicketBalance),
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
  referenceType?: string | null;
  referenceId?: string | null;
  description?: string | null;
  createdAt: string;
}

function normalizeTransaction(raw: RawWalletTransaction): WalletTransaction {
  return {
    id: raw.id,
    type: raw.type,
    amount: toNumber(raw.amount),
    balanceBefore: raw.balanceBefore !== undefined ? toNumber(raw.balanceBefore) : undefined,
    balanceAfter: raw.balanceAfter !== undefined ? toNumber(raw.balanceAfter) : undefined,
    referenceType: raw.referenceType ?? null,
    referenceId: raw.referenceId ?? null,
    description: raw.description ?? null,
    createdAt: raw.createdAt,
  };
}

const APPROVAL_MODES: readonly DepositApprovalMode[] = [
  "automatic",
  "manual",
  "local",
  "local_with_fallback",
];

function normalizeApprovalMode(value: unknown): DepositApprovalMode {
  const lower = toStr(value).trim().toLowerCase();
  return (APPROVAL_MODES as readonly string[]).includes(lower)
    ? (lower as DepositApprovalMode)
    : "automatic";
}

function normalizeProviderConfig(raw: Record<string, unknown>): DepositProviderConfig | null {
  const key = toStr(raw.key).toUpperCase();
  if (!isPaymentProvider(key)) return null;
  return {
    key,
    name: toStr(raw.name) || key,
    receiptCodeLabel: toStr(raw.receiptCodeLabel),
    helpText: raw.helpText ? toStr(raw.helpText) : null,
    requiresAmount: raw.requiresAmount !== false,
    settlementAccount: toStr(raw.settlementAccount),
    receiverName: toStr(raw.receiverName),
    enabled: raw.enabled !== false,
    approvalMode: normalizeApprovalMode(raw.approvalMode),
    configuredApprovalMode: raw.configuredApprovalMode
      ? normalizeApprovalMode(raw.configuredApprovalMode)
      : null,
    isFallbackActive: raw.isFallbackActive === true,
    fallbackUntil: raw.fallbackUntil ? toStr(raw.fallbackUntil) : null,
    receiptBaseUrl: raw.receiptBaseUrl ? toStr(raw.receiptBaseUrl) : null,
    guideVideoUrl: raw.guideVideoUrl ? toStr(raw.guideVideoUrl) : null,
  };
}

function normalizeTelebirrConfig(
  raw: Record<string, unknown> | undefined,
  providers: DepositProviderConfig[],
): TelebirrDepositConfig {
  const rawAccounts = Array.isArray(raw?.accounts) ? (raw?.accounts as unknown[]) : [];
  const receiverName = toStr(raw?.receiverName);
  const receiverPhoneLast4 = toStr(raw?.receiverPhoneLast4);
  let accounts = rawAccounts
    .map((entry) => {
      const acc = (entry ?? {}) as Record<string, unknown>;
      return {
        settlementAccount: toStr(acc.settlementAccount).trim(),
        receiverName: toStr(acc.receiverName) || receiverName,
        receiverPhoneLast4: toStr(acc.receiverPhoneLast4),
      };
    })
    .filter((acc) => acc.settlementAccount.length > 0);

  if (accounts.length === 0) {
    const telebirrProvider = providers.find((p) => p.key === "TELEBIRR");
    if (telebirrProvider?.settlementAccount) {
      accounts = [
        {
          settlementAccount: telebirrProvider.settlementAccount,
          receiverName: receiverName || telebirrProvider.receiverName,
          receiverPhoneLast4,
        },
      ];
    }
  }

  return {
    providerName: toStr(raw?.providerName) || "Telebirr",
    receiptHelpText: raw?.receiptHelpText ? toStr(raw.receiptHelpText) : null,
    receiptBaseUrl: toStr(raw?.receiptBaseUrl) || DEFAULT_TELEBIRR_RECEIPT_BASE_URL,
    receiverPhoneLast4,
    receiverName,
    accounts,
  };
}

function toPaginated<T>(
  data: PaginatedResponse<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): PaginatedResponse<T> {
  if (Array.isArray(data)) {
    return { items: data, pagination: { page, pageSize, total: data.length, totalPages: 1 } };
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  // Backend pagination meta uses `totalItems`; normalize to the app's `total`.
  const raw = (data?.pagination ?? {}) as Partial<PaginatedResponse<T>["pagination"]> & {
    totalItems?: number;
  };
  return {
    items,
    pagination: {
      page: toNumber(raw.page, page),
      pageSize: toNumber(raw.pageSize, pageSize),
      total: toNumber(raw.totalItems ?? raw.total, items.length),
      totalPages: toNumber(raw.totalPages, items.length > 0 ? 1 : 0),
    },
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
    const paginated = toPaginated(data, page, pageSize);
    return { ...paginated, items: paginated.items.map(normalizeTransaction) };
  },

  async getDepositConfig(): Promise<DepositConfigResponse> {
    const { data } = await apiClient.get<Record<string, unknown> | unknown[]>("/deposits/config");
    const record = Array.isArray(data) ? {} : (data ?? {});
    const providers = (Array.isArray(record.providers) ? record.providers : [])
      .map((p) => normalizeProviderConfig((p ?? {}) as Record<string, unknown>))
      .filter((p): p is DepositProviderConfig => p !== null);
    return {
      providers,
      telebirr: normalizeTelebirrConfig(
        record.telebirr as Record<string, unknown> | undefined,
        providers,
      ),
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
    return data ?? { code: "OK", message: "" };
  },

  async createDeposit(
    payload: CreateDepositDto,
    idempotencyKey?: string,
  ): Promise<CreateDepositResult> {
    const { data } = await apiClient.post<CreateDepositResult>(
      "/deposits",
      {
        provider: payload.provider,
        amount: String(payload.amount).trim(),
        transactionRef: payload.transactionRef.trim(),
        ...(payload.receiptParseStatus ? { receiptParseStatus: payload.receiptParseStatus } : {}),
        ...(payload.receiptParseStatus === "parsed" && payload.clientReceipt
          ? { clientReceipt: payload.clientReceipt }
          : {}),
      },
      {
        headers: { "Idempotency-Key": idempotencyKey || createIdempotencyKey("dep") },
        timeoutMs: DEPOSIT_CREATE_TIMEOUT_MS,
      },
    );
    return data;
  },

  async getActiveVerificationAttempt(
    provider: PaymentProvider,
    transactionRef: string,
  ): Promise<PendingDepositVerificationResponse | null> {
    const { data } = await apiClient.get<PendingDepositVerificationResponse | null>(
      "/deposits/verification-attempts/active",
      { params: { provider, transactionRef: transactionRef.trim() } },
    );
    return data || null;
  },

  async checkVerificationAttempt(attemptId: string): Promise<CreateDepositResult> {
    const { data } = await apiClient.post<CreateDepositResult>(
      `/deposits/verification-attempts/${encodeURIComponent(attemptId)}/check`,
      {},
      { timeoutMs: DEPOSIT_CHECK_TIMEOUT_MS },
    );
    return data;
  },

  async cancelVerificationAttempt(attemptId: string): Promise<void> {
    await apiClient.post(
      `/deposits/verification-attempts/${encodeURIComponent(attemptId)}/cancel`,
      {},
    );
  },

  /** Best-effort telemetry; never throws. */
  async reportTelebirrLookupFailure(transactionRef?: string, reason?: string): Promise<void> {
    try {
      await apiClient.post("/deposits/telebirr-lookup-failure", {
        ...(transactionRef ? { transactionRef: transactionRef.slice(0, 120) } : {}),
        ...(reason ? { reason: reason.slice(0, 250) } : {}),
      });
    } catch {
      // ignore
    }
  },

  async getMyDeposits(page = 1, pageSize = 20): Promise<PaginatedResponse<DepositRecord>> {
    const { data } = await apiClient.get<PaginatedResponse<DepositRecord> | DepositRecord[]>(
      "/deposits/me",
      { params: { page, pageSize }, headers: { "x-paginated": "true" } },
    );
    return toPaginated(data, page, pageSize);
  },

  async createWithdrawal(
    payload: CreateWithdrawalDto,
    idempotencyKey?: string,
  ): Promise<WithdrawalRecord> {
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
    const { data } = await apiClient.post<WithdrawalRecord>("/withdrawals", body, {
      headers: { "Idempotency-Key": idempotencyKey || createIdempotencyKey("wd") },
    });
    return data;
  },

  async getMyWithdrawals(page = 1, pageSize = 20): Promise<PaginatedResponse<WithdrawalRecord>> {
    const { data } = await apiClient.get<
      PaginatedResponse<WithdrawalRecord> | WithdrawalRecord[]
    >("/withdrawals/me", { params: { page, pageSize }, headers: { "x-paginated": "true" } });
    return toPaginated(data, page, pageSize);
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

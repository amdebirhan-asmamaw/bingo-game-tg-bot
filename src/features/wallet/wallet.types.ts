export type TransactionType =
  | "DEPOSIT"
  | "WITHDRAW_REQUEST"
  | "WITHDRAW_PAID"
  | "WITHDRAW_REFUND"
  | "GAME_ENTRY"
  | "PRIZE_WIN"
  | "REFUND"
  | "ADMIN_ADJUSTMENT"
  | "REGISTRATION_CASHBACK";

export type PaymentProvider = "TELEBIRR" | "CBE" | "AWASH" | "BOA";
export type WithdrawalProvider = "TELEBIRR" | "CBE";

export const PAYMENT_PROVIDERS: readonly PaymentProvider[] = ["CBE", "TELEBIRR", "AWASH", "BOA"];
export const WITHDRAWAL_PROVIDERS: readonly WithdrawalProvider[] = ["TELEBIRR", "CBE"];

export const PROVIDER_LABELS: Record<PaymentProvider, string> = {
  CBE: "CBE",
  TELEBIRR: "Telebirr",
  AWASH: "Awash Bank",
  BOA: "Bank of Abyssinia",
};

export function isPaymentProvider(value: unknown): value is PaymentProvider {
  return typeof value === "string" && (PAYMENT_PROVIDERS as readonly string[]).includes(value);
}

export interface WalletInfo {
  id: string;
  userId?: string;
  balance: number;
  lockedBalance: number;
  totalBalance: number;
  bonusCartelas: number;
  isFirstTimePlayer?: boolean;
  bigGameTicketBalance: number;
  bigGameTicketSlotId?: string | null;
  bigGameName?: string | null;
  updatedAt?: string;
}

export interface WalletTransaction {
  id: string;
  type: TransactionType | string;
  amount: number;
  balanceBefore?: number;
  balanceAfter?: number;
  referenceType?: string | null;
  referenceId?: string | null;
  description?: string | null;
  createdAt: string;
}

/** Backend `approvalMode` values (serialized lowercase by the API). */
export type DepositApprovalMode = "automatic" | "manual" | "local" | "local_with_fallback";

export interface DepositProviderConfig {
  key: PaymentProvider;
  name: string;
  receiptCodeLabel: string;
  helpText?: string | null;
  requiresAmount: boolean;
  settlementAccount: string;
  receiverName: string;
  enabled: boolean;
  approvalMode: DepositApprovalMode;
  configuredApprovalMode?: DepositApprovalMode | null;
  isFallbackActive?: boolean;
  fallbackUntil?: string | null;
  receiptBaseUrl?: string | null;
  guideVideoUrl?: string | null;
}

export interface TelebirrSettlementAccount {
  settlementAccount: string;
  receiverName: string;
  receiverPhoneLast4: string;
}

export interface TelebirrDepositConfig {
  providerName: string;
  receiptHelpText?: string | null;
  receiptBaseUrl: string;
  receiverPhoneLast4: string;
  receiverName: string;
  accounts: TelebirrSettlementAccount[];
}

export interface DepositConfigResponse {
  providers: DepositProviderConfig[];
  telebirr: TelebirrDepositConfig;
}

export type ReceiptParseStatus = "parsed" | "unavailable";

/** Telebirr receipt fields scraped from the official receipt page (see telebirr-receipt route). */
export interface TelebirrClientReceipt {
  invoiceNumber: string;
  transactionStatus: string;
  settledAmount: string;
  creditedPartyName: string;
  creditedPartyAccountNo: string;
}

export interface CreateDepositDto {
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
  receiptParseStatus?: ReceiptParseStatus;
  clientReceipt?: TelebirrClientReceipt;
}

export type CheckDepositRefCode = "OK" | "UNDER_REVIEW" | "ALREADY_USED";

export interface CheckDepositRefResponse {
  code: CheckDepositRefCode;
  message: string;
}

export interface PendingDepositVerificationResponse {
  verificationStatus: "pending";
  attemptId: string;
  code: "VERIFICATION_PENDING" | "VERIFICATION_UNAVAILABLE";
  message: string;
  retryAfterSeconds: number;
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
}

export type DepositStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface DepositRecord {
  id: string;
  userId?: string;
  provider: PaymentProvider;
  amount: string;
  verifiedAmount?: string | null;
  transactionRef: string;
  status: DepositStatus | string;
  rejectionReason?: string | null;
  createdAt: string;
  verifiedAt?: string | null;
  updatedAt?: string;
}

export type CreateDepositResult = DepositRecord | PendingDepositVerificationResponse;

export function isPendingDepositVerification(
  value: unknown,
): value is PendingDepositVerificationResponse {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    (value as { verificationStatus?: unknown }).verificationStatus === "pending" &&
    typeof (value as { attemptId?: unknown }).attemptId === "string"
  );
}

export interface CreateWithdrawalDto {
  provider: WithdrawalProvider;
  amount: string;
  receiverPhone?: string;
  receiverAccount?: string;
  password: string;
}

export type WithdrawalStatus = "PENDING" | "APPROVED" | "PAID" | "REJECTED" | "FAILED" | "REFUNDED";

export interface WithdrawalRecord {
  id: string;
  userId?: string;
  provider: WithdrawalProvider | string;
  amount: string;
  receiverPhone?: string | null;
  receiverAccount?: string | null;
  payoutRef?: string | null;
  status: WithdrawalStatus | string;
  adminNote?: string | null;
  createdAt: string;
  updatedAt?: string;
  paidAt?: string | null;
}

export interface RegistrationCashbackConfig {
  enabled: boolean;
  minimumCartelas?: number;
  cartelaThreshold?: number;
  cashbackAmount?: string | number;
  rewardBonusCartelas?: number;
  description?: string | null;
}

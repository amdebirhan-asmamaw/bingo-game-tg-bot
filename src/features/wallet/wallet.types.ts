export type TransactionType =
  | "DEPOSIT"
  | "WITHDRAW_REQUEST"
  | "WITHDRAW_PAID"
  | "WITHDRAW_REFUND"
  | "GAME_ENTRY"
  | "PRIZE_WIN"
  | "BONUS"
  | "REFUND"
  | "REGISTRATION_CASHBACK";

export type PaymentProvider = "TELEBIRR" | "CBE" | "AWASH" | "BOA";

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
  status?: "PENDING" | "COMPLETED" | "REJECTED" | "CANCELLED" | string;
  provider?: PaymentProvider;
  referenceNumber?: string;
  description?: string;
  createdAt: string;
}

export interface DepositProviderConfig {
  key: PaymentProvider;
  name: string;
  receiptCodeLabel: string;
  helpText?: string | null;
  requiresAmount: boolean;
  settlementAccount: string;
  receiverName: string;
  enabled: boolean;
  approvalMode: "AUTO" | "MANUAL" | string;
  receiptBaseUrl?: string | null;
  guideVideoUrl?: string | null;
}

export interface DepositConfigResponse {
  providers: DepositProviderConfig[];
  telebirr?: {
    providerName?: string;
    receiptHelpText?: string;
    receiptBaseUrl?: string;
    receiverPhoneLast4?: string;
    receiverName?: string;
    accounts?: Array<{
      id?: string;
      name?: string;
      phoneNumber?: string;
      accountNumber?: string;
    }>;
  };
}

export interface CreateDepositDto {
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
  receiptParseStatus?: "PARSED" | "UNPARSED" | "NOT_APPLICABLE";
}

export interface CheckDepositRefResponse {
  exists: boolean;
  alreadySubmitted?: boolean;
  status?: string;
  message?: string;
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

export interface DepositRecord {
  id: string;
  provider: PaymentProvider;
  amount: string;
  verifiedAmount?: string | null;
  transactionRef: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | string;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateWithdrawalDto {
  provider: "TELEBIRR" | "CBE";
  amount: string;
  receiverPhone?: string;
  receiverAccount?: string;
  password: string;
}

export interface WithdrawalRecord {
  id: string;
  provider: "TELEBIRR" | "CBE" | string;
  amount: string;
  receiverPhone?: string | null;
  receiverAccount?: string | null;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED" | string;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface RegistrationCashbackConfig {
  enabled: boolean;
  minimumCartelas?: number;
  cartelaThreshold?: number;
  cashbackAmount?: string | number;
  rewardBonusCartelas?: number;
  description?: string | null;
}

export type PaymentProvider = "TELEBIRR" | "CBE" | "AWASH" | "BOA";

export type TransactionType =
  | "ALL"
  | "DEPOSIT"
  | "WITHDRAW_REQUEST"
  | "WITHDRAW_PAID"
  | "WITHDRAW_REFUND"
  | "GAME_ENTRY"
  | "PRIZE_WIN"
  | "REFUND"
  | "ADMIN_ADJUSTMENT"
  | "REGISTRATION_CASHBACK";

export interface WalletBalance {
  id: string;
  balance: number;
  bonusCartelas: number;
  bigGameTicketBalance?: number;
  lockedBalance?: number;
}

export interface WalletTransaction {
  id: string;
  type:
    | "DEPOSIT"
    | "WITHDRAW_REQUEST"
    | "WITHDRAW_PAID"
    | "WITHDRAW_REFUND"
    | "GAME_ENTRY"
    | "PRIZE_WIN"
    | "REFUND"
    | "ADMIN_ADJUSTMENT"
    | "REGISTRATION_CASHBACK";
  amount: number;
  balanceBefore?: number;
  balanceAfter?: number;
  description?: string;
  referenceNumber?: string;
  provider?: PaymentProvider;
  status?: "PENDING" | "COMPLETED" | "REJECTED";
  createdAt: string;
}

export interface DepositConfigRequest {
  provider: PaymentProvider;
  accountNumber: string;
  accountName: string;
  minDepositAmount: number;
  maxDepositAmount: number;
  instructionText?: string;
}

export interface CreateDepositDto {
  provider: PaymentProvider;
  amount: number;
  transactionReference?: string;
  referenceNumber?: string;
  clientReceipt?: string;
}

export interface CreateWithdrawalDto {
  provider: PaymentProvider;
  amount: number;
  accountNumber: string;
  accountName?: string;
  accountHolderName?: string;
}

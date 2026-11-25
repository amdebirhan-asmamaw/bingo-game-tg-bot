export const SOCKET_EVENTS = {
  // Game & Session events
  GAME_NUMBER_CALLED: "game:number_called",
  GAME_STATUS_CHANGED: "game:status_changed",
  GAME_OPERATION_UPDATED: "game:operation_updated",
  GAME_BINGO_CHECKING: "game:bingo_checking",
  GAME_BINGO_CLAIMED: "game:bingo_claimed",
  GAME_BINGO_VALID: "game:bingo_valid",
  GAME_BINGO_INVALID: "game:bingo_invalid",
  GAME_BINGO_CLAIM_FAILED: "game:bingo_claim_failed",
  GAME_WINNER_WINDOW_STARTED: "game:winner_window_started",
  GAME_WINNER_WINDOW_JOINED: "game:winner_window_joined",
  GAME_FINISHED: "game:finished",
  GAME_CANCELLED: "game:cancelled",
  SESSION_UPDATED: "session:updated",
  SESSION_CARTELAS_UPDATED: "session:cartelas_updated",
  SESSION_PRIZE_UPDATED: "session:prize_updated",
  MY_CARTELA_REGISTERED: "my_cartela:registered",
  SLOT_CREATED: "slot:created",
  SLOT_UPDATED: "slot:updated",
  SLOT_STATUS_CHANGED: "slot:status_changed",
  SLOT_ENTRY_FEE_UPDATED: "slot:entry_fee_updated",
  CHAIN_ROUND_STARTED: "chain:round_started",
  CHAIN_ROUND_FINISHED: "chain:round_finished",

  // Wallet & Payments
  WALLET_UPDATED: "wallet:updated",
  WALLET_REGISTRATION_CASHBACK: "wallet:registration_cashback",
  DEPOSIT_UPDATED: "deposit:updated",
  WITHDRAWAL_UPDATED: "withdrawal:updated",

  // Support & Broadcasts
  ADMIN_BROADCAST: "admin:broadcast",
  ADMIN_BROADCAST_REMIND: "admin:broadcast_remind",
  ADMIN_BROADCAST_REMOVED: "admin:broadcast_removed",
  SUPPORT_NEW_MESSAGE: "support:new_message",
  SUPPORT_REPLY: "support:reply",
  SUPPORT_UPDATED: "support:updated",

  // User account & feature flags
  USER_FEATURE_SETTINGS: "user:feature_settings",
  USER_BLOCKED: "user:blocked",
  USER_UNBLOCKED: "user:unblocked",
} as const;

export interface GameStatusChangedPayload {
  id?: string;
  sessionId?: string;
  previousStatus?: string;
  newStatus?: string;
  status?: string;
  reason?: string;
  winnerWindowEndsAt?: string | null;
  nextAutoCallAt?: string | null;
  roundPausedUntil?: string | null;
  cancelledReason?: string | null;
}

export interface OperationUpdatedPayload {
  sessionId?: string;
  slotId?: string;
  operationsState?: string;
  operationsVersion?: number;
  autoCallEnabled?: boolean;
  autoCallIntervalMs?: number;
  nextAutoCallAt?: string | null;
  updatedReason?: string;
}

export interface SessionCartelaChange {
  cartelaId: string;
  cartelaNumber?: number;
  action: "REGISTERED" | "RESERVED" | "RELEASED" | "EXPIRED" | string;
  ownerUserId?: string;
  expiresAt?: string | null;
}

export interface CartelasUpdatedPayload {
  sessionId: string;
  slotId?: string;
  registeredCartelasCount?: number;
  registeredCount?: number;
  prizeAmount?: string | number;
  changes?: SessionCartelaChange[];
}

export interface WalletUpdatedPayload {
  id?: string;
  userId?: string;
  balance?: string | number;
  lockedBalance?: string | number;
  totalBalance?: string | number;
  bonusCartelaBalance?: number;
  isFirstTimePlayer?: boolean;
  bigGameTicketBalance?: number;
  bigGameTicketSlotId?: string | null;
  bigGameName?: string | null;
}

export interface RegistrationCashbackPayload {
  userId?: string;
  amount?: string | number;
  rewardEtb?: string | number;
  cartelaCount?: number;
  sessionQualifyingCount?: number;
  lifetimeQualifyingCount?: number;
  tierMinCartelas?: number;
  gameSessionId?: string;
  balance?: string | number;
  transactionId?: string;
}

export interface UserFeatureSettingsPayload {
  autoMarkGranted?: boolean;
  autoMarkEnabled?: boolean;
  autoBingoGranted?: boolean;
  autoBingoEnabled?: boolean;
  featureSettingsVersion?: number;
}

/**
 * Cartela Reservation & Payment Source Types
 * Ported from Flutter mobile app's cartela_reservation_model.dart & blocked_cartela_reason.dart
 */

export type PaymentSource = "WALLET" | "BONUS" | "TICKET";

export type BlockedCartelaReason =
  | "ALREADY_TAKEN"
  | "INSUFFICIENT_FUNDS"
  | "SESSION_LOCKED"
  | "ROUND_LIMIT_REACHED"
  | "EXPIRED_HOLD";

export interface CartelaReservation {
  reservationId: string;
  cartelaIds: string[];
  expiresAt: string; // ISO string
  sessionId: string;
  secondsRemaining: number;
}

export interface BulkRegistrationResult {
  successfulCartelaIds: string[];
  failedCartelas: Array<{
    cartelaId: string;
    cartelaNumber: number;
    reason: BlockedCartelaReason;
    message?: string;
  }>;
}

export function getBlockedReasonMessage(reason: BlockedCartelaReason): string {
  switch (reason) {
    case "ALREADY_TAKEN":
      return "Taken by another player just now";
    case "INSUFFICIENT_FUNDS":
      return "Insufficient wallet balance";
    case "SESSION_LOCKED":
      return "Game registration is already closed";
    case "ROUND_LIMIT_REACHED":
      return "Maximum cartela limit reached for this round";
    case "EXPIRED_HOLD":
      return "Reservation hold timed out. Please select again.";
    default:
      return "Cartela unavailable";
  }
}

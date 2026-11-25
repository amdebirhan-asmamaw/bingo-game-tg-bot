export type CartelaStatus = "REGISTERED" | "WINNER" | "BLOCKED" | "CANCELLED";

export interface Cartela {
  /** `GameCartela.id` (unique per registration in a session). */
  id: string;
  /** Underlying catalog `Cartela.id`. */
  cartelaId: string;
  cartelaNumber: number;
  sessionId: string;
  userId?: string;
  status: CartelaStatus;
  isWinner?: boolean;
  paymentSource?: string | null;
  blockReason?: string | null;
  blockCheckedAt?: string | null;
  activeNumberWhenBlocked?: number | null;
  /** 5 columns (`[B, I, N, G, O]`), each 5 numbers (center free = `0`). */
  matrix: number[][];
}

export interface CatalogCartelaEntry {
  id: string;
  cartelaNumber: number;
}

export interface CatalogCartelasPage {
  items: CatalogCartelaEntry[];
  nextCursor: string | null;
  total: number;
}

export interface RegisterCartelasRequest {
  sessionId: string;
  cartelaIds?: string[];
  cartelaNumbers?: number[];
  count?: number;
  paymentSource?: "MONEY_WALLET" | "BONUS_CARTELA" | "BIG_GAME_TICKET";
}

export interface BulkRegisterFailure {
  cartelaId?: string;
  cartelaNumber?: number;
  reason?: string;
  code?: string;
}

export interface RegisterCartelasResponse {
  success: boolean;
  registeredCount: number;
  cartelas: Cartela[];
  failures?: BulkRegisterFailure[];
  totalDeducted?: number;
  newBalance?: number;
}

export type CartelaStatus = "REGISTERED" | "WINNER" | "BLOCKED" | "CANCELLED";

/** A cartela registered in a session. `id` is the GameCartela id; `cartelaId` the catalog card. */
export interface Cartela {
  id: string;
  cartelaId: string;
  cartelaNumber: number;
  sessionId: string;
  userId?: string;
  status: CartelaStatus;
  /** 5 columns × 5 rows; 0 marks the FREE cell. */
  matrix: number[][];
  blockReason?: string | null;
  activeNumberWhenBlocked?: { letter: string; number: number } | null;
}

/** A catalog card (number only, the board is fetched on demand). */
export interface CartelaCatalogItem {
  id: string;
  cartelaNumber: number;
}

export interface BulkRegistrationFailure {
  cartelaId: string;
  cartelaNumber: number;
  reason: string;
}

export interface BulkRegistrationResult {
  registered: Cartela[];
  failures: BulkRegistrationFailure[];
  /** Full list of my cartelas in the session after the call, when the backend sends it. */
  myCartelas: Cartela[] | null;
}

export type CartelaStatus = "REGISTERED" | "WINNER" | "BLOCKED" | "CANCELLED";

export interface Cartela {
  id: string;
  cartelaNumber: number;
  sessionId: string;
  userId?: string;
  status: CartelaStatus;
  matrix: number[][]; // 5 columns of numbers
}

export interface RegisterCartelasRequest {
  sessionId: string;
  cartelaIds?: string[];
  cartelaNumbers?: number[];
  count?: number;
  paymentSource?: "MONEY_WALLET" | "BONUS_CARTELA" | "BIG_GAME_TICKET";
}

export interface RegisterCartelasResponse {
  success: boolean;
  registeredCount: number;
  cartelas: Cartela[];
  totalDeducted: number;
  newBalance?: number;
}

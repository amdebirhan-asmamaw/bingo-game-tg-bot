import type { Cartela } from "@/features/cartelas/cartelas.types";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import type { GameSession, SessionWinnerResult } from "./games.types";

/**
 * Winner-results rows for the chain round that just finished (mobile
 * `chainInterRoundDialogResults`). During the pause `/winner-results` returns the
 * last round's winners; the round's winner list (round plan, else that round's
 * socket payload) names them, so filter defensively. Without a list (reload
 * mid-pause), or if the filter would hide every row, the rows are taken as-is —
 * never show fewer winners than the server returned for the round.
 */
export function chainInterRoundResults(
  results: readonly SessionWinnerResult[],
  round: Pick<ChainRoundEvent, "winners"> | null | undefined,
): SessionWinnerResult[] {
  if (!round || round.winners.length === 0) return [...results];
  const ids = new Set(round.winners.map((w) => w.cartelaId).filter((id): id is string => Boolean(id)));
  const numbers = new Set(round.winners.map((w) => w.cartelaNumber));
  const matched = results.filter(
    (r) => ids.has(r.gameCartelaId) || ids.has(r.cartelaId) || numbers.has(r.cartelaNumber),
  );
  return matched.length > 0 ? matched : [...results];
}

/**
 * Chain rounds share one session: a card that won an earlier round is playable
 * again (backend resets it to REGISTERED when the round advances). While a chain
 * session is PLAYING past round 1 no card can be a current-round winner — a valid
 * claim moves the session to WINNER_WINDOW first — so any WINNER status there is a
 * stale cache entry (mobile `normalizeChainPlayableCartelas`). BLOCKED stays blocked.
 */
export function normalizeChainPlayableCartelas<C extends Pick<Cartela, "status">>(
  cartelas: C[],
  session: Pick<GameSession, "isChainGame" | "status" | "roundIndex" | "currentRound">,
): C[] {
  const round = session.roundIndex ?? session.currentRound ?? 1;
  if (!session.isChainGame || session.status !== "PLAYING" || round <= 1) return cartelas;
  if (!cartelas.some((c) => c.status === "WINNER")) return cartelas;
  return cartelas.map((c) => (c.status === "WINNER" ? { ...c, status: "REGISTERED" as const } : c));
}

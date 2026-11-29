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
  return mergeRoundWinnerRows(results, round).results;
}

/** One winner of a decided chain round, as named by the round plan or `chain:round_finished`. */
export interface RoundWinnerRef {
  cartelaId?: string;
  cartelaNumber: number;
  amount?: string | number | null;
}

export interface MergedRoundWinners {
  /** Board rows for the round's winners, each carrying that winner's per-round share. */
  results: SessionWinnerResult[];
  /** Round winners whose board row hasn't arrived yet (fetch lag / stale cache). */
  missingNumbers: number[];
}

function positiveAmount(value: string | number | null | undefined): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Reconcile `/winner-results` rows with the round's authoritative winner list:
 * - keeps only rows that belong to the round, in the list's order;
 * - takes each card's amount from the round list (its per-round share), so a row
 *   fetched mid-window with a whole-pool split can never show the wrong prize;
 * - reports winners still missing a row, so the caller can refetch.
 * If the list matches no row at all it is stale (an earlier round's event): the
 * server's rows are shown as-is rather than hiding every winner.
 */
export function mergeRoundWinnerRows(
  rows: readonly SessionWinnerResult[],
  round: { winners: readonly RoundWinnerRef[] } | null | undefined,
): MergedRoundWinners {
  if (!round || round.winners.length === 0) return { results: [...rows], missingNumbers: [] };
  const results: SessionWinnerResult[] = [];
  const used = new Set<string>();
  const missingNumbers: number[] = [];
  for (const winner of round.winners) {
    const row = rows.find(
      (r) =>
        !used.has(r.gameCartelaId) &&
        ((winner.cartelaId != null && (r.gameCartelaId === winner.cartelaId || r.cartelaId === winner.cartelaId)) ||
          r.cartelaNumber === winner.cartelaNumber),
    );
    if (!row) {
      missingNumbers.push(winner.cartelaNumber);
      continue;
    }
    used.add(row.gameCartelaId);
    const share = positiveAmount(winner.amount);
    results.push(share != null && share !== row.amount ? { ...row, amount: share } : row);
  }
  if (results.length === 0) return { results: [...rows], missingNumbers: [] };
  return { results, missingNumbers };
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

/** Winners pager order: the player's own cards first, then by cartela number. */
export function orderWinnerResults(results: readonly SessionWinnerResult[]): SessionWinnerResult[] {
  return [...results].sort((a, b) => Number(b.isMine) - Number(a.isMine) || a.cartelaNumber - b.cartelaNumber);
}

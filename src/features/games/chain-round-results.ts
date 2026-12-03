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
  return mergeRoundWinnerRows(results, round, null, { allowMismatchedFallback: true }).results;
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

/** Split a round prize across `count` winners using floor-cents + remainder distribution. */
function splitRoundPrize(pool: number, count: number): number[] {
  if (count <= 0 || !Number.isFinite(pool) || pool <= 0) return [];
  const totalCents = Math.floor(Math.round(pool * 100));
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;
  return Array.from({ length: count }, (_, idx) => (baseCents + (idx < remainder ? 1 : 0)) / 100);
}

/** Merge secondary board rows (e.g. from `/round-winners`) for any winner missing in `primary`. */
export function mergeFallbackWinnerRows(
  primary: readonly SessionWinnerResult[],
  secondary: readonly SessionWinnerResult[],
): SessionWinnerResult[] {
  if (secondary.length === 0) return [...primary];
  const seenIds = new Set(primary.map((r) => r.gameCartelaId));
  const seenNumbers = new Set(primary.map((r) => r.cartelaNumber));
  const merged = [...primary];
  for (const row of secondary) {
    if (seenIds.has(row.gameCartelaId) || seenNumbers.has(row.cartelaNumber)) continue;
    seenIds.add(row.gameCartelaId);
    seenNumbers.add(row.cartelaNumber);
    merged.push(row);
  }
  return merged;
}

/**
 * Reconcile `/winner-results` rows with the round's authoritative winner list:
 * - keeps only rows that belong to the round, in the list's order;
 * - takes each card's amount from the round list (its per-round share), or clamps to
 *   `fallbackRoundPrize` so a row with a whole-chain pool split never shows the wrong prize;
 * - reports winners still missing a row, so the caller can refetch.
 * If the list matches no row at all it is stale (an earlier round's event): the
 * server's rows are shown as-is rather than hiding every winner.
 */
export function mergeRoundWinnerRows(
  rows: readonly SessionWinnerResult[],
  round: { winners: readonly RoundWinnerRef[] } | null | undefined,
  fallbackRoundPrize?: number | null,
  options?: { allowMismatchedFallback?: boolean },
): MergedRoundWinners {
  const validRoundPrize = positiveAmount(fallbackRoundPrize);
  const clampAmounts = (list: SessionWinnerResult[]): SessionWinnerResult[] => {
    if (validRoundPrize == null || list.length === 0) return list;
    const totalShown = list.reduce((sum, r) => sum + r.amount, 0);
    if (totalShown <= validRoundPrize + 0.01) return list;
    const shares = splitRoundPrize(validRoundPrize, list.length);
    return list.map((r, idx) => ({ ...r, amount: shares[idx] ?? r.amount }));
  };

  if (!round || round.winners.length === 0) {
    return { results: clampAmounts([...rows]), missingNumbers: [] };
  }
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
  if (results.length === 0 && options?.allowMismatchedFallback && rows.length > 0) {
    return { results: clampAmounts([...rows]), missingNumbers: [] };
  }
  return { results: clampAmounts(results), missingNumbers };
}

/**
 * Chain rounds share one session: a card that won an earlier round is playable
 * again (backend resets it to REGISTERED when the round advances). While a chain
 * session is PLAYING past round 1 no card can be a current-round winner — a valid
 * claim moves the session to WINNER_WINDOW first — so any WINNER status there is a
 * stale cache entry (mobile `normalizeChainPlayableCartelas`). BLOCKED stays blocked.
 */
function hasDecidedRoundBefore(
  roundResults: GameSession["roundResults"] | undefined,
  round: number,
): boolean {
  if (!roundResults?.length) return false;
  return roundResults.some(
    (r) =>
      r.roundIndex < round &&
      (r.isDecided ??
        (r.outcome === "WON" ||
          r.outcome === "NO_WINNER" ||
          r.outcome === "FORFEITED" ||
          r.state === "WON" ||
          r.state === "NO_WINNER" ||
          r.state === "FORFEITED")),
  );
}

export function normalizeChainPlayableCartelas<C extends Pick<Cartela, "status"> & { id?: string; cartelaNumber?: number }>(
  cartelas: C[],
  session: Pick<GameSession, "isChainGame" | "status" | "roundIndex" | "currentRound"> &
    Partial<Pick<GameSession, "roundPausedUntil" | "roundResults">>,
  finalRoundWinners?: readonly Pick<SessionWinnerResult, "gameCartelaId" | "cartelaNumber">[],
): C[] {
  if (!session.isChainGame) return cartelas;
  const round = session.roundIndex ?? session.currentRound ?? 1;
  if (session.status === "PLAYING" && round > 1) {
    const authoritativeAdvance =
      session.roundPausedUntil != null ||
      (session.roundResults != null
        ? hasDecidedRoundBefore(session.roundResults, round)
        : session.roundPausedUntil === undefined);
    if (!authoritativeAdvance) return cartelas;
    if (!cartelas.some((c) => c.status === "WINNER")) return cartelas;
    return cartelas.map((c) => (c.status === "WINNER" ? { ...c, status: "REGISTERED" as const } : c));
  }
  if (session.status === "FINISHED" && finalRoundWinners && finalRoundWinners.length > 0) {
    const winnerIds = new Set(finalRoundWinners.map((w) => w.gameCartelaId));
    const winnerNums = new Set(finalRoundWinners.map((w) => w.cartelaNumber));
    const isFinalWinner = (c: C) =>
      (c.id != null && winnerIds.has(c.id)) ||
      (c.cartelaNumber != null && winnerNums.has(c.cartelaNumber));
    if (!cartelas.some((c) => c.status === "WINNER" && !isFinalWinner(c))) return cartelas;
    return cartelas.map((c) =>
      c.status === "WINNER" && !isFinalWinner(c) ? { ...c, status: "REGISTERED" as const } : c,
    );
  }
  return cartelas;
}

/** Find which decided chain round a cartela number belongs to (newest round first). */
export function resolveChainRoundForCartela(
  cartelaNumber: number,
  rounds: ReadonlyArray<{
    roundIndex: number;
    winners?: ReadonlyArray<{ cartelaNumber: number }>;
    winnerResults?: ReadonlyArray<{ cartelaNumber: number }>;
  }>,
): number | null {
  const sorted = [...rounds].sort((a, b) => b.roundIndex - a.roundIndex);
  for (const round of sorted) {
    if (round.winnerResults?.some((w) => w.cartelaNumber === cartelaNumber)) return round.roundIndex;
    if (round.winners?.some((w) => w.cartelaNumber === cartelaNumber)) return round.roundIndex;
  }
  return null;
}

/** Winners pager order: the player's own cards first, then by cartela number. */
export function orderWinnerResults(results: readonly SessionWinnerResult[]): SessionWinnerResult[] {
  return [...results].sort((a, b) => Number(b.isMine) - Number(a.isMine) || a.cartelaNumber - b.cartelaNumber);
}

/** Resolve the authoritative terminal round index without falling back to an earlier round. */
export function resolveChainTerminalRoundIndex({
  currentRound,
  roundCount,
  status,
}: {
  currentRound: number;
  roundCount?: number | null;
  status: string;
}): number {
  const normalizedCurrent = Math.max(1, currentRound);
  return status === "FINISHED" ? Math.max(normalizedCurrent, roundCount ?? 1) : normalizedCurrent;
}

const TERMINAL_CHAIN_STATUSES: ReadonlySet<string> = new Set(["FINISHED", "NO_WINNER", "CANCELLED"]);

/**
 * A `chain:round_finished` / `chain:round_started` event that must not patch the session:
 * the session already ended, or the event names the final round (the backend reports the
 * final round via `game:finished`, never `chain:round_finished`).
 */
export function isStaleChainRoundEvent(
  prev: Pick<GameSession, "status">,
  event: Pick<ChainRoundEvent, "finishedRoundIndex" | "roundCount">,
): boolean {
  if (TERMINAL_CHAIN_STATUSES.has(prev.status)) return true;
  return (
    event.finishedRoundIndex != null && event.roundCount != null && event.finishedRoundIndex >= event.roundCount
  );
}

/**
 * Label for a chain round of a terminal session when no round data has arrived yet.
 * A FINISHED chain won every round (the final round's win ends it); a NO_WINNER chain won
 * every round before the one where the balls ran out, which (and any later one) is forfeited.
 */
export function terminalChainRoundState(
  status: string,
  roundIndex: number,
  currentRound: number,
  hasWinners: boolean,
): "WON" | "FORFEITED" | "NO_WINNER" {
  if (hasWinners || status === "FINISHED") return "WON";
  if (status === "NO_WINNER") return roundIndex < currentRound ? "WON" : "FORFEITED";
  return "NO_WINNER";
}

import type { Cartela } from "@/features/cartelas/cartelas.types";
import type {
  BigGameSlotRoundWinners,
  ChainRoundResult,
  ChainSessionRoundWinners,
  GameSession,
  SessionWinnerResult,
  WinnerPayout,
} from "./games.types";

/**
 * Pure winner-display, deduplication, and completeness helpers matching Mobile's
 * `session_winner_results_for_display.dart` and `round_winner_history_adapters.dart`.
 */

export function hasValidWinnerMatrix(matrix: readonly (readonly number[])[] | undefined): boolean {
  if (!Array.isArray(matrix) || matrix.length !== 5) return false;
  let nonZeroCount = 0;
  for (const col of matrix) {
    if (!Array.isArray(col) || col.length !== 5) return false;
    for (const value of col) {
      if (typeof value === "number" && value > 0) nonZeroCount += 1;
    }
  }
  return nonZeroCount >= 24;
}

/** Whether a winner entry has full board + winning pattern info ready for dialog rendering. */
export function isCompleteWinnerResultForModal(entry: SessionWinnerResult): boolean {
  if (!(entry.cartelaNumber > 0)) return false;
  if (!hasValidWinnerMatrix(entry.matrix)) return false;
  const hasPattern =
    (entry.completedPatterns?.length ?? 0) > 0 ||
    entry.winningCellIndices.length > 0 ||
    (entry.patternNumbers?.length ?? 0) > 0;
  return hasPattern;
}

/** Score entry richness so deduplication keeps the fullest representation. */
export function scoreWinnerResultCompleteness(entry: SessionWinnerResult): number {
  let score = 0;
  if (entry.cartelaNumber > 0) score += 2;
  if (hasValidWinnerMatrix(entry.matrix)) score += 16;
  if ((entry.completedPatterns?.length ?? 0) > 0) score += 8;
  if (entry.winningCellIndices.length > 0) score += 4;
  if (entry.amount > 0) score += 2;
  if (entry.lastCalledNumber != null || entry.winningBallCellIndex != null) score += 1;
  if (entry.phoneNumber) score += 1;
  return score;
}

function dedupeKeyFor(entry: SessionWinnerResult): string {
  if (entry.gameCartelaId) return `gc:${entry.gameCartelaId}`;
  if (entry.cartelaId) return `c:${entry.cartelaId}`;
  if (entry.cartelaNumber > 0) return `n:${entry.cartelaNumber}:${entry.isMine ? "me" : "other"}`;
  return `idx:${entry.amount}`;
}

export interface MergeWinnerDisplayInput {
  apiResults: readonly SessionWinnerResult[];
  myCartelas?: readonly Cartela[];
  winnerPayouts?: readonly WinnerPayout[];
  lastCalledNumber?: { letter: string; number: number } | null;
}

/**
 * Merge API winner results with locally owned `myCartelas` boards and `winnerPayouts`,
 * deduplicating entries by cartela identity while preserving the highest-completeness row.
 */
export function mergeSessionWinnerResultsForDisplay({
  apiResults,
  myCartelas = [],
  winnerPayouts = [],
  lastCalledNumber = null,
}: MergeWinnerDisplayInput): SessionWinnerResult[] {
  if (apiResults.length === 0) return [];

  const cartelaByGameId = new Map<string, Cartela>();
  const cartelaByCatalogId = new Map<string, Cartela>();
  const cartelaByNumber = new Map<number, Cartela>();
  for (const c of myCartelas) {
    if (c.id) cartelaByGameId.set(c.id, c);
    if (c.cartelaId) cartelaByCatalogId.set(c.cartelaId, c);
    if (c.cartelaNumber > 0) cartelaByNumber.set(c.cartelaNumber, c);
  }

  const payoutById = new Map<string, WinnerPayout>();
  const payoutByNumber = new Map<number, WinnerPayout>();
  for (const p of winnerPayouts) {
    if (p.cartelaId) payoutById.set(p.cartelaId, p);
    if (p.cartelaNumber > 0) payoutByNumber.set(p.cartelaNumber, p);
  }

  const deduped = new Map<string, SessionWinnerResult>();
  const order: string[] = [];

  for (const raw of apiResults) {
    const ownCard =
      cartelaByGameId.get(raw.gameCartelaId) ??
      cartelaByCatalogId.get(raw.cartelaId) ??
      (raw.cartelaNumber > 0 ? cartelaByNumber.get(raw.cartelaNumber) : undefined);
    const payout =
      payoutById.get(raw.gameCartelaId) ??
      payoutById.get(raw.cartelaId) ??
      (raw.cartelaNumber > 0 ? payoutByNumber.get(raw.cartelaNumber) : undefined);

    const enriched: SessionWinnerResult = {
      ...raw,
      cartelaNumber: raw.cartelaNumber > 0 ? raw.cartelaNumber : (ownCard?.cartelaNumber ?? payout?.cartelaNumber ?? 0),
      isMine: raw.isMine || Boolean(ownCard) || payout?.owner === "ME",
      amount: raw.amount > 0 ? raw.amount : (payout?.amount ?? 0),
      matrix: hasValidWinnerMatrix(raw.matrix)
        ? raw.matrix
        : ownCard && hasValidWinnerMatrix(ownCard.matrix)
          ? ownCard.matrix
          : raw.matrix,
      lastCalledNumber: raw.lastCalledNumber ?? lastCalledNumber ?? null,
    };

    const key = dedupeKeyFor(enriched);
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, enriched);
      order.push(key);
    } else if (scoreWinnerResultCompleteness(enriched) > scoreWinnerResultCompleteness(existing)) {
      deduped.set(key, {
        ...existing,
        ...enriched,
        isMine: existing.isMine || enriched.isMine,
        amount: enriched.amount > 0 ? enriched.amount : existing.amount,
      });
    }
  }

  return order.map((key) => deduped.get(key)!);
}

/** Return only winner entries complete enough for modal board rendering. */
export function filterCompleteModalWinnerResults(
  results: readonly SessionWinnerResult[],
): SessionWinnerResult[] {
  return results.filter(isCompleteWinnerResultForModal);
}

/** Expected winner numbers that do not yet have a complete modal entry. */
export function resolveMissingWinnerNumbers(
  completeResults: readonly SessionWinnerResult[],
  expectedNumbers: readonly number[],
): number[] {
  if (expectedNumbers.length === 0) return [];
  const present = new Set(completeResults.map((r) => r.cartelaNumber));
  const missing: number[] = [];
  const seenMissing = new Set<number>();
  for (const num of expectedNumbers) {
    if (num > 0 && !present.has(num) && !seenMissing.has(num)) {
      seenMissing.add(num);
      missing.push(num);
    }
  }
  return missing;
}

/** Collect unique expected winner cartela numbers across all authoritative round/session sources. */
export function collectExpectedWinnerNumbers({
  roundWinners,
  winnerPayouts,
  sessionWinnerResults,
  roundResults,
  roundIndex,
}: {
  roundWinners?: ReadonlyArray<{ cartelaNumber: number }> | null;
  winnerPayouts?: ReadonlyArray<{ cartelaNumber: number }> | null;
  sessionWinnerResults?: ReadonlyArray<{ cartelaNumber: number }> | null;
  roundResults?: ReadonlyArray<{
    roundIndex: number;
    isDecided?: boolean;
    winners?: ReadonlyArray<{ cartelaNumber: number }>;
  }> | null;
  roundIndex?: number | null;
}): number[] {
  const numbers: number[] = [];
  const seen = new Set<number>();
  const add = (num: number | undefined | null) => {
    if (typeof num === "number" && Number.isFinite(num) && num > 0 && !seen.has(num)) {
      seen.add(num);
      numbers.push(num);
    }
  };
  for (const w of roundWinners ?? []) add(w.cartelaNumber);
  for (const p of winnerPayouts ?? []) add(p.cartelaNumber);
  for (const r of sessionWinnerResults ?? []) add(r.cartelaNumber);
  if (roundIndex != null && roundResults?.length) {
    const matchingRound = roundResults.find(
      (r) => r.roundIndex === roundIndex && r.isDecided !== false,
    );
    for (const w of matchingRound?.winners ?? []) add(w.cartelaNumber);
  }
  return numbers;
}

/** Auto-show gate mirroring Mobile's winnerResultsReadyForDialog + settle grace. */
export function isWinnerAutoShowReady({
  completeCount,
  missingCount,
  isFetching,
  hasSettled,
}: {
  completeCount: number;
  missingCount: number;
  isFetching: boolean;
  hasSettled: boolean;
}): boolean {
  if (completeCount <= 0) return false;
  if (missingCount === 0 && !isFetching) return true;
  return hasSettled;
}

export interface AllRoundsWinnerGroup {
  roundIndex: number;
  roundCount: number;
  status: string;
  outcome?: string;
  isForfeited: boolean;
  gameRuleKey: string | null;
  gameRuleName: string | null;
  winningBallLetter?: string | null;
  winningBallNumber?: number | null;
  prizeAmount: number;
  winnerResults: SessionWinnerResult[];
  pendingNumbers: number[];
}

interface BuildAllRoundsInput {
  isChainGame?: boolean;
  isBigGame?: boolean;
  chainRounds?: ChainSessionRoundWinners | null;
  chainPlan?: readonly ChainRoundResult[] | null;
  bigGameRounds?: BigGameSlotRoundWinners | null;
  sessionRoundResults?: readonly ChainRoundResult[] | null;
  activeResults?: readonly SessionWinnerResult[];
  activeRoundIndex?: number | null;
  activePendingNumbers?: readonly number[];
  roundCount?: number;
}

/**
 * Pure round-grouped winner cards adapter used by both `WinnerDialog` ("All Rounds" tab)
 * and inline `AllRoundsWinnerCards` in `RoundFinishedBanner`. Never leaks one round's
 * boards into another round.
 */
export function buildAllRoundsWinnerGroups({
  isChainGame = false,
  isBigGame = false,
  chainRounds,
  chainPlan,
  bigGameRounds,
  sessionRoundResults,
  activeResults = [],
  activeRoundIndex = null,
  activePendingNumbers = [],
  roundCount,
}: BuildAllRoundsInput): AllRoundsWinnerGroup[] {
  if (isBigGame && bigGameRounds?.rounds.length) {
    const total = bigGameRounds.roundCount ?? roundCount ?? bigGameRounds.rounds.length;
    return [...bigGameRounds.rounds]
      .sort((a, b) => a.roundIndex - b.roundIndex)
      .map((round) => ({
        roundIndex: round.roundIndex,
        roundCount: Math.max(total, round.roundIndex),
        status: round.status,
        outcome: round.status,
        isForfeited: round.status === "FORFEITED" || round.status === "CANCELLED",
        gameRuleKey: null,
        gameRuleName: null,
        prizeAmount: Number(round.prizeAmount ?? 0),
        winnerResults: round.winnerResults,
        pendingNumbers: [],
      }));
  }

  if (!isChainGame) return [];

  const groupsByRound = new Map<number, AllRoundsWinnerGroup>();
  const rawPlan = chainPlan?.length ? chainPlan : (sessionRoundResults ?? []);
  const decidedFromPlan = rawPlan.filter((r) => r.isDecided !== false);
  const totalRounds = Math.max(
    roundCount ?? 0,
    chainRounds?.roundCount ?? 0,
    activeRoundIndex ?? 0,
    rawPlan.reduce((m, r) => Math.max(m, r.roundIndex), 0),
    chainRounds?.rounds.reduce((m, r) => Math.max(m, r.roundIndex), 0) ?? 0,
  );

  for (const round of chainRounds?.rounds ?? []) {
    groupsByRound.set(round.roundIndex, {
      roundIndex: round.roundIndex,
      roundCount: Math.max(totalRounds, round.roundIndex),
      status: round.status,
      outcome: round.outcome ?? round.status,
      isForfeited: (round.outcome ?? round.status) === "FORFEITED",
      gameRuleKey: round.gameRuleKey ?? null,
      gameRuleName: round.gameRuleName ?? null,
      winningBallLetter: round.winningBallLetter ?? null,
      winningBallNumber: round.winningBallNumber ?? null,
      prizeAmount: Number(round.prizeAmount ?? 0),
      winnerResults: round.winnerResults,
      pendingNumbers: [],
    });
  }

  for (const plan of decidedFromPlan) {
    const outcome = plan.outcome || plan.state || "WON";
    const isForfeited = outcome === "FORFEITED";
    const existing = groupsByRound.get(plan.roundIndex);
    const matchingActive =
      activeRoundIndex != null && plan.roundIndex === activeRoundIndex ? activeResults : [];
    const resultsForRound =
      existing && existing.winnerResults.length > 0 ? existing.winnerResults : matchingActive;
    const present = new Set(resultsForRound.map((r) => r.cartelaNumber));
    const missingFromPlan = (plan.winners ?? [])
      .map((w) => w.cartelaNumber)
      .filter((num) => num > 0 && !present.has(num));
    const pendingNumbers =
      activeRoundIndex != null && plan.roundIndex === activeRoundIndex && activePendingNumbers.length > 0
        ? Array.from(new Set([...missingFromPlan, ...activePendingNumbers]))
        : missingFromPlan;

    if (!existing) {
      groupsByRound.set(plan.roundIndex, {
        roundIndex: plan.roundIndex,
        roundCount: Math.max(totalRounds, plan.roundIndex),
        status: plan.state ?? outcome,
        outcome,
        isForfeited,
        gameRuleKey: plan.gameRule?.key ?? plan.gameRuleKey ?? null,
        gameRuleName: plan.gameRule?.name ?? plan.gameRuleName ?? null,
        winningBallLetter: plan.winningBallLetter ?? null,
        winningBallNumber: plan.winningBallNumber ?? null,
        prizeAmount: Number(plan.prizeAmount ?? 0),
        winnerResults: [...resultsForRound],
        pendingNumbers,
      });
    } else if (resultsForRound.length > existing.winnerResults.length || pendingNumbers.length > 0) {
      groupsByRound.set(plan.roundIndex, {
        ...existing,
        winningBallLetter: existing.winningBallLetter ?? plan.winningBallLetter ?? null,
        winningBallNumber: existing.winningBallNumber ?? plan.winningBallNumber ?? null,
        winnerResults: [...resultsForRound],
        pendingNumbers,
      });
    } else if (
      (existing.winningBallNumber == null && plan.winningBallNumber != null) ||
      (existing.winningBallLetter == null && plan.winningBallLetter != null)
    ) {
      groupsByRound.set(plan.roundIndex, {
        ...existing,
        winningBallLetter: existing.winningBallLetter ?? plan.winningBallLetter ?? null,
        winningBallNumber: existing.winningBallNumber ?? plan.winningBallNumber ?? null,
      });
    }
  }

  // Synthesize the active/terminal round if `activeResults` already arrived before `chainPlan`
  // or `/round-winners` caught up, so Round 3 is never silently dropped behind Rounds 1–2.
  if (
    activeRoundIndex != null &&
    (activeResults.length > 0 || activePendingNumbers.length > 0) &&
    !groupsByRound.has(activeRoundIndex)
  ) {
    const planEntry = rawPlan.find((r) => r.roundIndex === activeRoundIndex);
    const outcome = planEntry?.outcome || planEntry?.state || "WON";
    if (outcome !== "FORFEITED") {
      const present = new Set(activeResults.map((r) => r.cartelaNumber));
      const missingFromPlan = (planEntry?.winners ?? [])
        .map((w) => w.cartelaNumber)
        .filter((num) => num > 0 && !present.has(num));
      const activePrizeSum = activeResults.reduce(
        (sum, r) => sum + (Number.isFinite(r.amount) ? r.amount : 0),
        0,
      );
      groupsByRound.set(activeRoundIndex, {
        roundIndex: activeRoundIndex,
        roundCount: Math.max(totalRounds, activeRoundIndex),
        status: planEntry?.state && planEntry.state !== "CURRENT" && planEntry.state !== "UPCOMING" ? planEntry.state : "FINISHED",
        outcome: outcome === "CURRENT" || outcome === "UPCOMING" ? "WON" : outcome,
        isForfeited: false,
        gameRuleKey: planEntry?.gameRule?.key ?? planEntry?.gameRuleKey ?? null,
        gameRuleName: planEntry?.gameRule?.name ?? planEntry?.gameRuleName ?? null,
        winningBallLetter: planEntry?.winningBallLetter ?? activeResults[0]?.lastCalledNumber?.letter ?? null,
        winningBallNumber: planEntry?.winningBallNumber ?? activeResults[0]?.lastCalledNumber?.number ?? null,
        prizeAmount: Number(planEntry?.prizeAmount ?? 0) || activePrizeSum,
        winnerResults: [...activeResults],
        pendingNumbers: Array.from(new Set([...missingFromPlan, ...activePendingNumbers])),
      });
    }
  }

  return Array.from(groupsByRound.values()).sort((a, b) => a.roundIndex - b.roundIndex);
}

/** Helper to pull session payout summaries cleanly whether named `winnerPayouts` or on `roundResults`. */
export function extractSessionWinnerPayouts(session: Pick<GameSession, "winnerPayouts">): WinnerPayout[] {
  return session.winnerPayouts ?? [];
}

/**
 * Chain final review (Mobile `shouldShowChainFinalWinnerCartelaDialog` parity): the
 * all-rounds cards are shown only once the final round's group exists. A partial list
 * ([R1, R2] while R3 is still finalizing) would make R2 look like the last round, so it is
 * held back: "loading" while the final round is awaited, "failed" (with Retry) after the
 * wait expires.
 */
export function resolveChainFinalRoundsView({
  groups,
  finalRoundIndex,
  waitExpired,
}: {
  groups: readonly AllRoundsWinnerGroup[];
  finalRoundIndex: number;
  waitExpired: boolean;
}): { groups: readonly AllRoundsWinnerGroup[]; awaitingFinal: boolean; finalMissing: boolean } {
  if (groups.some((g) => g.roundIndex >= finalRoundIndex)) {
    return { groups, awaitingFinal: false, finalMissing: false };
  }
  return { groups: [], awaitingFinal: !waitExpired, finalMissing: waitExpired };
}

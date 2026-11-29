import type { CartelaPatternEvaluation } from "./cartela-pattern-evaluator";

/** Cards further than this from winning share one rank (mobile `maxRemainsToSort`). */
export const MAX_REMAINS_TO_SORT = 4;
const FAR_RANK = 999;

export interface SortableArenaEntry {
  cartela: { cartelaNumber: number; status: string };
  /**
   * Progress on the player's marks (mobile `CartelaMarkedPatternEvaluator`): dabbing a
   * card moves it up as it gets close (≤ 4 left). With auto-mark, marks = called numbers.
   */
  sort: Pick<
    CartelaPatternEvaluation,
    "hasLocalPatternComplete" | "isOneAway" | "missingCellCount" | "completedClassicLineCount"
  > & { markedCount: number };
}

function remainingRank(p: SortableArenaEntry["sort"]): number {
  if (p.hasLocalPatternComplete) return 0;
  if (p.isOneAway) return 1;
  return p.missingCellCount <= MAX_REMAINS_TO_SORT ? p.missingCellCount : FAR_RANK;
}

/**
 * Status tier, in every phase: winners on top (mobile: a won card's pattern is
 * complete, so it leads), playable cards next, blocked/cancelled cards at the bottom
 * — they can't win, so they never take space above playable ones.
 */
function statusTier(status: string): number {
  if (status === "WINNER") return 0;
  if (status === "REGISTERED") return 1;
  return 2;
}

/**
 * Status tier, then mobile `_compareSmart`: complete → one away → fewest remaining
 * cells (up to 4), then more marked cells, then lower cartela number. Cards further
 * than 4 away keep the caller's order.
 */
export function compareSmart(a: SortableArenaEntry, b: SortableArenaEntry): number {
  const tier = statusTier(a.cartela.status) - statusTier(b.cartela.status);
  if (tier !== 0) return tier;
  const ra = remainingRank(a.sort);
  const rb = remainingRank(b.sort);
  if (ra !== rb) return ra - rb;
  if (ra === FAR_RANK) return 0;
  if (a.sort.markedCount !== b.sort.markedCount) return b.sort.markedCount - a.sort.markedCount;
  return a.cartela.cartelaNumber - b.cartela.cartelaNumber;
}

/** Stable SMART sort (the only mode — mobile default "sort by remains"). */
export function sortArenaEntries<T extends SortableArenaEntry>(entries: readonly T[]): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((x, y) => compareSmart(x.entry, y.entry) || x.index - y.index)
    .map((x) => x.entry);
}

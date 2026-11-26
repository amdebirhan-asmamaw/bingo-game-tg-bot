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

/** Claimable cards first; settled (winner/blocked/cancelled) cards sink to the end. */
function settledRank(status: string, reviewMode: boolean): number {
  if (status === "REGISTERED") return reviewMode ? 1 : 0;
  if (status === "WINNER") return reviewMode ? 0 : 1;
  return 2;
}

/**
 * Mobile `_compareSmart`: complete → one away → fewest remaining cells (up to 4),
 * then more marked cells, then lower cartela number. In review mode winners lead
 * (mobile `reviewSmart`). Ties keep the caller's order.
 */
export function compareSmart(a: SortableArenaEntry, b: SortableArenaEntry, reviewMode = false): number {
  const settled = settledRank(a.cartela.status, reviewMode) - settledRank(b.cartela.status, reviewMode);
  if (settled !== 0) return settled;
  const ra = remainingRank(a.sort);
  const rb = remainingRank(b.sort);
  if (ra !== rb) return ra - rb;
  if (ra === FAR_RANK) return 0;
  if (a.sort.markedCount !== b.sort.markedCount) return b.sort.markedCount - a.sort.markedCount;
  return a.cartela.cartelaNumber - b.cartela.cartelaNumber;
}

/** Stable SMART sort (the only mode — mobile default "sort by remains"). */
export function sortArenaEntries<T extends SortableArenaEntry>(entries: readonly T[], reviewMode = false): T[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((x, y) => compareSmart(x.entry, y.entry, reviewMode) || x.index - y.index)
    .map((x) => x.entry);
}

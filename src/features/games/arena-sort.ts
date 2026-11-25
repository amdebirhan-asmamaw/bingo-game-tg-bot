import type { CartelaPatternEvaluation } from "./cartela-pattern-evaluator";

export type ArenaSortMode = "smart" | "lines" | "manual";

/** Cards further than this from winning share one rank (mobile `maxRemainsToSort`). */
export const MAX_REMAINS_TO_SORT = 4;
const FAR_RANK = 999;

export interface SortableArenaEntry {
  cartela: { cartelaNumber: number; status: string };
  /** Evaluation against called numbers (not manual taps) — stable while the player dabs. */
  progress: Pick<
    CartelaPatternEvaluation,
    "hasLocalPatternComplete" | "isOneAway" | "missingCellCount" | "completedClassicLineCount"
  > & { markedCount: number };
}

function remainingRank(p: SortableArenaEntry["progress"]): number {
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
  const ra = remainingRank(a.progress);
  const rb = remainingRank(b.progress);
  if (ra !== rb) return ra - rb;
  if (ra === FAR_RANK) return 0;
  if (a.progress.markedCount !== b.progress.markedCount) return b.progress.markedCount - a.progress.markedCount;
  return a.cartela.cartelaNumber - b.cartela.cartelaNumber;
}

/** Stable sort for every arena mode. */
export function sortArenaEntries<T extends SortableArenaEntry>(
  entries: readonly T[],
  mode: ArenaSortMode,
  reviewMode = false,
): T[] {
  const indexed = entries.map((entry, index) => ({ entry, index }));
  const cmp =
    mode === "smart"
      ? (a: T, b: T) => compareSmart(a, b, reviewMode)
      : mode === "lines"
        ? (a: T, b: T) => b.progress.completedClassicLineCount - a.progress.completedClassicLineCount
        : (a: T, b: T) => a.cartela.cartelaNumber - b.cartela.cartelaNumber;
  indexed.sort((x, y) => cmp(x.entry, y.entry) || x.index - y.index);
  return indexed.map((x) => x.entry);
}

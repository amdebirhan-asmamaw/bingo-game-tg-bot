/**
 * Pure registration rules mirroring the backend
 * (`game-category.util.ts`, `registration-payment.util.ts`, `games.service.ts`).
 */

export const DEFAULT_BONUS_MAX_CARTELAS = 5;

/** Backend `canUseBonusCartelaBalance`: only NORMAL games accept bonus cartelas. */
export function canUseBonusCartelas(category?: string | null): boolean {
  return category === "NORMAL";
}

export interface RemainingSlotsOptions {
  category?: string | null;
  remainingFreeCartelas?: number | null;
}

/** How many more cartelas the player may register (Infinity when uncapped). */
export function remainingCartelaSlots(
  maxCartelasPerPlayer: number | null | undefined,
  ownedCount: number,
  options?: RemainingSlotsOptions,
): number {
  const category = options?.category;
  if (category === "BONUS" && options?.remainingFreeCartelas != null) {
    return Math.max(0, options.remainingFreeCartelas);
  }
  if (category === "BIG_GAME") {
    return Number.POSITIVE_INFINITY;
  }
  if (category === "BONUS" || category === "BIG_GOTD") {
    const cap =
      maxCartelasPerPlayer != null && maxCartelasPerPlayer > 0
        ? maxCartelasPerPlayer
        : DEFAULT_BONUS_MAX_CARTELAS;
    return Math.max(0, cap - ownedCount);
  }
  if (maxCartelasPerPlayer == null || maxCartelasPerPlayer <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, maxCartelasPerPlayer - ownedCount);
}

export interface RegistrationCostInput {
  count: number;
  entryFee: number;
  category?: string | null;
  /** BONUS games are free. */
  isFreeGame: boolean;
  /** Bonus cartelas are spent before money on NORMAL sessions only. */
  bonusCartelas: number;
  isBigGame: boolean;
  payWithTickets: boolean;
  tickets: number;
}

export interface RegistrationCost {
  cashCost: number;
  bonusUsed: number;
  ticketsUsed: number;
  /** Selected more cards than tickets available when paying with tickets. */
  ticketShortfall: number;
}

export function registrationCost(input: RegistrationCostInput): RegistrationCost {
  const count = Math.max(0, input.count);
  const freeEntry = input.isFreeGame || input.category === "BONUS";
  if (freeEntry) return { cashCost: 0, bonusUsed: 0, ticketsUsed: 0, ticketShortfall: 0 };
  const bigGame = input.isBigGame || input.category === "BIG_GAME";
  if (bigGame && input.payWithTickets) {
    const ticketsUsed = Math.min(count, Math.max(0, input.tickets));
    return { cashCost: 0, bonusUsed: 0, ticketsUsed, ticketShortfall: count - ticketsUsed };
  }
  const bonusEligible =
    input.category != null ? canUseBonusCartelas(input.category) : !bigGame;
  const bonusUsed = bonusEligible ? Math.min(count, Math.max(0, input.bonusCartelas)) : 0;
  return {
    cashCost: (count - bonusUsed) * Math.max(0, input.entryFee),
    bonusUsed,
    ticketsUsed: 0,
    ticketShortfall: 0,
  };
}

/** Unbiased Fisher–Yates sample of `count` items. */
export function sampleWithoutReplacement<T>(items: readonly T[], count: number, random: () => number = Math.random): T[] {
  const pool = [...items];
  const take = Math.min(Math.max(0, count), pool.length);
  for (let i = 0; i < take; i += 1) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, take);
}

export type PickerCellState = "available" | "mine" | "taken" | "held" | "heldByMe";

export interface AffordableInput {
  /** Cash wallet balance; null/undefined when unknown (guest) — no cap applied. */
  walletBalance: number | null | undefined;
  entryFee: number;
  category?: string | null;
  isFreeGame: boolean;
  bonusCartelas: number;
  isBigGame: boolean;
  payWithTickets: boolean;
  tickets: number;
}

/**
 * How many cartelas the player can pay for right now (mobile
 * `minCartelaSelectionCap` affordable side). Infinity when unknown or free.
 */
export function affordableCartelaCount(input: AffordableInput): number {
  if (input.isFreeGame || input.category === "BONUS") return Number.POSITIVE_INFINITY;
  const bigGame = input.isBigGame || input.category === "BIG_GAME";
  if (bigGame && input.payWithTickets) return Math.max(0, input.tickets);
  if (input.walletBalance == null) return Number.POSITIVE_INFINITY;
  const bonus = canUseBonusCartelas(input.category) ? Math.max(0, input.bonusCartelas) : 0;
  const fee = Math.max(0, input.entryFee);
  const paid = fee > 0 ? Math.floor(Math.max(0, input.walletBalance) / fee) : Number.POSITIVE_INFINITY;
  return paid + bonus;
}

/** Registration picker renders this many cartelas at a time; reshuffling cycles to other cards. */
export const PICKER_BATCH_SIZE = 300;

export interface ShuffledDeckState {
  deckIds: readonly string[];
  offset: number;
  step: number;
}

/** Build an initial shuffled deck covering every cartela id in the catalog. */
export function createShuffledDeck(
  items: readonly { id: string }[],
  random: () => number = Math.random,
): ShuffledDeckState {
  return {
    deckIds: sampleWithoutReplacement(items, items.length, random).map((item) => item.id),
    offset: 0,
    step: 0,
  };
}

/**
 * Advance to the next batch of other cartelas on shuffle:
 * - when > batchSize cards remain unseen, moves to the next 300-card slice cleanly;
 * - when reaching the tail (< batchSize unseen left), puts unseen cards first and freshly reshuffles the rest.
 */
export function nextShuffledDeckWindow(
  current: ShuffledDeckState,
  items: readonly { id: string }[],
  batchSize: number = PICKER_BATCH_SIZE,
  random: () => number = Math.random,
): ShuffledDeckState {
  const size = Math.max(1, batchSize);
  if (items.length <= size) {
    return {
      deckIds: sampleWithoutReplacement(items, items.length, random).map((item) => item.id),
      offset: 0,
      step: current.step + 1,
    };
  }
  const nextOffset = current.offset + size;
  if (nextOffset + size <= current.deckIds.length) {
    return {
      deckIds: current.deckIds,
      offset: nextOffset,
      step: current.step + 1,
    };
  }
  const unseenTail = current.deckIds.slice(nextOffset);
  const unseenSet = new Set(unseenTail);
  const rest = items.filter((item) => !unseenSet.has(item.id));
  const reshuffledTail = sampleWithoutReplacement(unseenTail, unseenTail.length, random);
  const reshuffledRest = sampleWithoutReplacement(rest, rest.length, random).map((item) => item.id);
  return {
    deckIds: [...reshuffledTail, ...reshuffledRest],
    offset: 0,
    step: current.step + 1,
  };
}

export function sliceShuffledDeckWindow(
  state: ShuffledDeckState,
  batchSize: number = PICKER_BATCH_SIZE,
): string[] {
  const size = Math.max(0, batchSize);
  return state.deckIds.slice(state.offset, state.offset + size);
}

export interface PickerBatch<T> {
  visible: T[];
  /** Cards matching the current view before batching. */
  total: number;
  hasMore: boolean;
}

/**
 * Cards to render: a number search spans the whole catalog (sorted by number);
 * otherwise the shuffled order is cut to `visibleCount`.
 */
export function buildPickerBatch<T extends { id: string; cartelaNumber: number }>(
  items: readonly T[],
  shuffledIds: readonly string[] | null | undefined,
  query: string,
  visibleCount: number,
): PickerBatch<T> {
  const q = query.trim();
  if (q) {
    const matches = items
      .filter((i) => String(i.cartelaNumber).startsWith(q))
      .sort((a, b) => a.cartelaNumber - b.cartelaNumber);
    return { visible: matches, total: matches.length, hasMore: false };
  }
  let ordered: T[] = [...items];
  if (shuffledIds && shuffledIds.length > 0) {
    const byId = new Map(items.map((i) => [i.id, i]));
    ordered = [];
    for (const id of shuffledIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    byId.forEach((rest) => ordered.push(rest));
  }
  const count = Math.max(0, visibleCount);
  return { visible: ordered.slice(0, count), total: ordered.length, hasMore: ordered.length > count };
}

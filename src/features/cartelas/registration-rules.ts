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

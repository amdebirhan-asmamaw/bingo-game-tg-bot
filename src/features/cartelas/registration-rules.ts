/**
 * Pure registration rules mirroring the backend
 * (games.service.ts assertCategoryCartelaLimit, registration-payment.util.ts).
 */

/** How many more cartelas the player may register (Infinity when uncapped). */
export function remainingCartelaSlots(maxCartelasPerPlayer: number | null | undefined, ownedCount: number): number {
  if (maxCartelasPerPlayer == null || maxCartelasPerPlayer <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, maxCartelasPerPlayer - ownedCount);
}

export interface RegistrationCostInput {
  count: number;
  entryFee: number;
  /** BONUS games are free. */
  isFreeGame: boolean;
  /** Bonus cartelas are spent before money on non-Big-Game sessions. */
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
  if (input.isFreeGame) return { cashCost: 0, bonusUsed: 0, ticketsUsed: 0, ticketShortfall: 0 };
  if (input.isBigGame && input.payWithTickets) {
    const ticketsUsed = Math.min(count, Math.max(0, input.tickets));
    return { cashCost: 0, bonusUsed: 0, ticketsUsed, ticketShortfall: count - ticketsUsed };
  }
  const bonusUsed = input.isBigGame ? 0 : Math.min(count, Math.max(0, input.bonusCartelas));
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

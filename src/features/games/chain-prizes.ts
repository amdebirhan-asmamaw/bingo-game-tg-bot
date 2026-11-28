import type { ChainRoundResult, GameSession } from "./games.types";

export interface ChainPrizeSummary {
  /** Whole-chain pool (all rounds). */
  total: number;
  /** Prize of the round being played / about to be played. */
  currentRound: number;
  /** One prize per round (index 0 = R1). */
  perRound: number[];
}

function toAmount(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Prize figures for a chain game (mobile `ChainGameInfoStrip`): the session's
 * `prizeAmount` is the whole-chain pool, `roundPrizes` / the round plan give each
 * round's share, and `roundPrizeAmount` is the active round's prize.
 */
export function chainPrizeSummary(
  session: Pick<
    GameSession,
    "prizeAmount" | "prizePool" | "roundPrizes" | "roundPrizeAmount" | "roundCount" | "roundIndex" | "currentRound"
  >,
  plan?: readonly Pick<ChainRoundResult, "roundIndex" | "prizeAmount">[] | null,
): ChainPrizeSummary {
  const roundCount = Math.max(1, session.roundCount ?? 1, plan?.length ?? 0);
  const perRound = Array.from({ length: roundCount }, (_, idx) => {
    const fromPlan = plan?.find((r) => r.roundIndex === idx + 1)?.prizeAmount;
    return toAmount(fromPlan) ?? toAmount(session.roundPrizes?.[idx]) ?? 0;
  });
  const summed = perRound.reduce((sum, p) => sum + p, 0);
  const total = toAmount(session.prizeAmount) ?? toAmount(session.prizePool) ?? summed;
  const round = Math.min(roundCount, Math.max(1, session.roundIndex ?? session.currentRound ?? 1));
  const currentRound = perRound[round - 1] || toAmount(session.roundPrizeAmount) || total;
  return { total: total > 0 ? total : summed, currentRound, perRound };
}

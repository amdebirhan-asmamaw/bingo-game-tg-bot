"use client";

import { useEffect, useRef } from "react";
import { FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { evaluateCartelaRule, type GameRuleType } from "@/features/games/cartela-pattern-evaluator";
import { getClaimStore } from "./claim-store";

interface AutoBingoOptions {
  enabled: boolean;
  sessionId: string | null | undefined;
  cartelas: readonly Cartela[];
  cellsById: ReadonlyMap<string, readonly (number | null)[]>;
  calledNumbers: ReadonlySet<number>;
  /** Order of the latest ball: each card is tried at most once per ball. */
  highestOrder: number;
  rule: GameRuleType;
  claimsOpen: boolean;
}

/**
 * Auto-Bingo (mobile `auto_bingo_runtime.dart`): after each ball, evaluate every
 * claimable card against the called numbers (not manual marks) and claim the
 * complete ones with `claimSource: "AUTO"`. The backend only accepts a claim on the
 * ball that completed the pattern, so one attempt per card per ball is enough.
 */
export function useAutoBingo({
  enabled,
  sessionId,
  cartelas,
  cellsById,
  calledNumbers,
  highestOrder,
  rule,
  claimsOpen,
}: AutoBingoOptions): void {
  const attemptedRef = useRef(new Set<string>());

  useEffect(() => {
    attemptedRef.current.clear();
  }, [sessionId]);

  useEffect(() => {
    if (!enabled || !sessionId || !claimsOpen || highestOrder <= 0) return;
    const store = getClaimStore(sessionId);
    for (const cartela of cartelas) {
      if (cartela.status !== "REGISTERED") continue;
      const key = `${cartela.id}:${highestOrder}`;
      if (attemptedRef.current.has(key)) continue;
      const phase = store.get(cartela.id).phase;
      if (phase !== "idle" && phase !== "failed") continue;

      const cells = cellsById.get(cartela.id) ?? [];
      const calledIndices = new Set<number>([FREE_CELL_INDEX]);
      cells.forEach((n, idx) => {
        if (n !== null && calledNumbers.has(n)) calledIndices.add(idx);
      });
      if (!evaluateCartelaRule(cartela.id, calledIndices, rule).isClaimReady) continue;

      attemptedRef.current.add(key);
      store.claim(cartela.id, "AUTO");
    }
  }, [enabled, sessionId, cartelas, cellsById, calledNumbers, highestOrder, rule, claimsOpen]);
}

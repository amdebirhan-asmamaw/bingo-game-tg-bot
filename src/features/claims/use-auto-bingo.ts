"use client";

import { useEffect, useRef } from "react";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { canAutoClaim } from "./claim-eligibility";
import { getClaimStore } from "./claim-store";

interface AutoBingoOptions {
  enabled: boolean;
  sessionId: string | null | undefined;
  cartelas: readonly Cartela[];
  /** Cards whose pattern is complete on called numbers (evaluated once per ball by the arena). */
  readyCartelaIds: ReadonlySet<string>;
  /** Order of the latest ball: each card is tried at most once per ball. */
  highestOrder: number;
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
  readyCartelaIds,
  highestOrder,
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
      if (!canAutoClaim(store.get(cartela.id))) continue;

      if (!readyCartelaIds.has(cartela.id)) continue;

      attemptedRef.current.add(key);
      store.claim(cartela.id, "AUTO");
    }
  }, [enabled, sessionId, cartelas, readyCartelaIds, highestOrder, claimsOpen]);
}

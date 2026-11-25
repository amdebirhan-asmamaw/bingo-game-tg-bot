"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import {
  evaluateCartelaRule,
  type CartelaPatternEvaluation,
  type GameRuleType,
} from "../cartela-pattern-evaluator";

/**
 * Legacy reducer kept exported for backward compatibility with unit tests.
 */
export type MarksMap = Readonly<Record<string, readonly number[]>>;
export const EMPTY_MARKS: readonly number[] = Object.freeze([]);

type MarksAction =
  | { type: "toggle"; cartelaId: string; cellIndex: number }
  | {
      type: "autoMark";
      cells: ReadonlyMap<string, readonly (number | null)[]>;
      called: ReadonlySet<number>;
    }
  | { type: "reset" };

export function marksReducer(state: MarksMap, action: MarksAction): MarksMap {
  switch (action.type) {
    case "toggle": {
      const current = state[action.cartelaId] ?? EMPTY_MARKS;
      const next = current.includes(action.cellIndex)
        ? current.filter((i) => i !== action.cellIndex)
        : [...current, action.cellIndex];
      return { ...state, [action.cartelaId]: next };
    }
    case "autoMark": {
      let changed = false;
      const next: Record<string, readonly number[]> = { ...state };
      action.cells.forEach((cells, cartelaId) => {
        const current = state[cartelaId] ?? EMPTY_MARKS;
        const additions: number[] = [];
        cells.forEach((num, idx) => {
          if (num !== null && action.called.has(num) && !current.includes(idx)) additions.push(idx);
        });
        if (additions.length > 0) {
          next[cartelaId] = [...current, ...additions];
          changed = true;
        }
      });
      return changed ? next : state;
    }
    case "reset":
      return Object.keys(state).length === 0 ? state : {};
    default:
      return state;
  }
}

const MARKS_STORAGE_PREFIX = "fb_manual_marks_v2:";

function readPersistedManualNumbers(storageKey: string | null): number[] {
  if (!storageKey || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

function savePersistedManualNumbers(storageKey: string | null, nums: readonly number[]): void {
  if (!storageKey || typeof window === "undefined") return;
  try {
    if (nums.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(nums));
    }
  } catch {
    // Ignore storage quota errors
  }
}

type ManualNumbersAction =
  | { type: "hydrate"; numbers: number[] }
  | { type: "toggleNumber"; num: number }
  | { type: "reset" };

function manualNumbersReducer(state: readonly number[], action: ManualNumbersAction): readonly number[] {
  switch (action.type) {
    case "hydrate":
      return action.numbers;
    case "toggleNumber":
      return state.includes(action.num)
        ? state.filter((n) => n !== action.num)
        : [...state, action.num];
    case "reset":
      return state.length === 0 ? state : [];
    default:
      return state;
  }
}

export interface MarkableCartela {
  id: string;
  matrix: number[][];
}

/**
 * Pure helper evaluating a cartela strictly against authoritative `calledNumbers`
 * (never manual marks), preventing uncalled manual taps from triggering false Auto-Bingo claims.
 */
export function evaluateAuthoritativeCartela(
  cartelaId: string,
  cells: readonly (number | null)[],
  calledNumbers: ReadonlySet<number>,
  rule: GameRuleType,
): CartelaPatternEvaluation {
  const authoritativeSet = new Set<number>([FREE_CELL_INDEX]);
  cells.forEach((num, idx) => {
    if (num !== null && calledNumbers.has(num)) {
      authoritativeSet.add(idx);
    }
  });
  return evaluateCartelaRule(cartelaId, authoritativeSet, rule);
}

/**
 * Cross-cartela manual marking by number (`B:5`) persisted per `(userId, sessionId)`
 * in `localStorage`. Auto-marks are virtual (derived from `calledNumbers` when enabled)
 * and NEVER persisted or mixed into manual marks.
 *
 * Returns BOTH:
 * - `evalResult`: visual evaluation against `effectiveMarks` (for board UI & sorting)
 * - `authoritativeEval`: strict evaluation against `calledNumbers` (for Auto-Bingo safety!)
 */
export function useArenaMarks<C extends MarkableCartela>(
  cartelas: C[],
  calledNumbers: ReadonlySet<number>,
  rule: GameRuleType,
  autoMarkEnabled: boolean,
  sessionId?: string | null,
  userId?: string | null,
) {
  const storageKey =
    sessionId && userId ? `${MARKS_STORAGE_PREFIX}${userId}:${sessionId}` : null;

  const [manualNumbers, dispatchManual] = useReducer(manualNumbersReducer, [] as readonly number[]);
  const hydratedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (hydratedKeyRef.current === storageKey) return;
    hydratedKeyRef.current = storageKey;
    dispatchManual({ type: "hydrate", numbers: readPersistedManualNumbers(storageKey) });
  }, [storageKey]);

  useEffect(() => {
    if (hydratedKeyRef.current !== storageKey) return;
    savePersistedManualNumbers(storageKey, manualNumbers);
  }, [storageKey, manualNumbers]);

  const manualNumbersSet = useMemo(() => new Set(manualNumbers), [manualNumbers]);

  const cellsById = useMemo(() => {
    const map = new Map<string, readonly (number | null)[]>();
    cartelas.forEach((c) => map.set(c.id, flattenCartelaMatrix(c.matrix)));
    return map;
  }, [cartelas]);

  const evaluations = useMemo(
    () =>
      cartelas.map((cartela) => {
        const cells = cellsById.get(cartela.id) ?? [];
        const markedIndicesList: number[] = [];
        const markedSet = new Set<number>([FREE_CELL_INDEX]);

        cells.forEach((num, idx) => {
          if (idx === FREE_CELL_INDEX || num === null) return;
          const isMarked =
            manualNumbersSet.has(num) || (autoMarkEnabled && calledNumbers.has(num));
          if (isMarked) {
            markedIndicesList.push(idx);
            markedSet.add(idx);
          }
        });

        const evalResult = evaluateCartelaRule(cartela.id, markedSet, rule);
        const authoritativeEval = evaluateAuthoritativeCartela(
          cartela.id,
          cells,
          calledNumbers,
          rule,
        );

        return {
          cartela,
          marks: markedIndicesList as readonly number[],
          evalResult,
          authoritativeEval,
        };
      }),
    [cartelas, cellsById, manualNumbersSet, autoMarkEnabled, calledNumbers, rule],
  );

  // Tapping cellIndex on any cartela toggles that number across ALL owned cartelas simultaneously!
  const toggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => {
      if (cellIndex === FREE_CELL_INDEX) return;
      const cells = cellsById.get(cartelaId);
      const num = cells?.[cellIndex];
      if (typeof num === "number" && num > 0) {
        dispatchManual({ type: "toggleNumber", num });
      }
    },
    [cellsById],
  );

  const resetMarks = useCallback(() => {
    dispatchManual({ type: "reset" });
    savePersistedManualNumbers(storageKey, []);
  }, [storageKey]);

  return { evaluations, cellsById, toggleMark, resetMarks };
}

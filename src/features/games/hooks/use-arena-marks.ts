"use client";

import { useCallback, useEffect, useMemo, useReducer } from "react";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import {
  evaluateCartelaRule,
  type CartelaPatternEvaluation,
  type GameRuleType,
} from "../cartela-pattern-evaluator";

/** Per-cartela marked cell indices. Arrays are replaced only when a cartela's marks change. */
export type MarksMap = Readonly<Record<string, readonly number[]>>;

export const EMPTY_MARKS: readonly number[] = Object.freeze([]);

type MarksAction =
  | { type: "toggle"; cartelaId: string; cellIndex: number }
  | { type: "autoMark"; cells: ReadonlyMap<string, readonly (number | null)[]>; called: ReadonlySet<number> }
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
      // One pass over every cartela; untouched cartelas keep their array identity.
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

/** Results are cached by marks-array identity, so only cartelas whose marks changed re-evaluate. */
const evaluationCache = new WeakMap<readonly number[], Map<string, CartelaPatternEvaluation>>();

function evaluateCached(
  cartelaId: string,
  marks: readonly number[],
  rule: GameRuleType,
): CartelaPatternEvaluation {
  let byKey = evaluationCache.get(marks);
  if (!byKey) {
    byKey = new Map();
    evaluationCache.set(marks, byKey);
  }
  const key = `${rule}:${cartelaId}`;
  let result = byKey.get(key);
  if (!result) {
    const set = new Set(marks);
    set.add(FREE_CELL_INDEX);
    result = evaluateCartelaRule(cartelaId, set, rule);
    byKey.set(key, result);
  }
  return result;
}

interface MarkableCartela {
  id: string;
  matrix: number[][];
}

export function useArenaMarks<C extends MarkableCartela>(
  cartelas: C[],
  calledNumbers: ReadonlySet<number>,
  rule: GameRuleType,
  autoMarkEnabled: boolean,
) {
  const [marks, dispatch] = useReducer(marksReducer, {} as MarksMap);

  const cellsById = useMemo(() => {
    const map = new Map<string, readonly (number | null)[]>();
    cartelas.forEach((c) => map.set(c.id, flattenCartelaMatrix(c.matrix)));
    return map;
  }, [cartelas]);

  useEffect(() => {
    if (autoMarkEnabled) dispatch({ type: "autoMark", cells: cellsById, called: calledNumbers });
  }, [autoMarkEnabled, cellsById, calledNumbers]);

  const evaluations = useMemo(
    () =>
      cartelas.map((cartela) => ({
        cartela,
        marks: marks[cartela.id] ?? EMPTY_MARKS,
        evalResult: evaluateCached(cartela.id, marks[cartela.id] ?? EMPTY_MARKS, rule),
      })),
    [cartelas, marks, rule],
  );

  // Comma-joined called numbers present on each card: memoised cards re-render only
  // when one of their own numbers is called.
  const calledOnCardKeys = useMemo(() => {
    const map = new Map<string, string>();
    cellsById.forEach((cells, id) => {
      let key = "";
      for (const n of cells) if (n !== null && calledNumbers.has(n)) key += key ? `,${n}` : `${n}`;
      map.set(id, key);
    });
    return map;
  }, [cellsById, calledNumbers]);

  const toggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => dispatch({ type: "toggle", cartelaId, cellIndex }),
    [],
  );
  const resetMarks = useCallback(() => dispatch({ type: "reset" }), []);

  return { evaluations, cellsById, calledOnCardKeys, toggleMark, resetMarks };
}

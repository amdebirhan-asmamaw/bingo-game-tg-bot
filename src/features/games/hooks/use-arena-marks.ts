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

const MARKS_STORAGE_PREFIX = "fb_marks:";
const MARKS_INDEX_KEY = "fb_marks_index";
const MAX_PERSISTED_SESSIONS = 8;

export interface MarksStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultMarksStorage(): MarksStorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readPersistedMarks(
  persistenceKey: string | null | undefined,
  storage: MarksStorageLike | null = defaultMarksStorage(),
): MarksMap {
  if (!persistenceKey || !storage) return {};
  try {
    const raw = storage.getItem(`${MARKS_STORAGE_PREFIX}${persistenceKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, readonly number[]> = {};
    for (const [cardId, arr] of Object.entries(parsed)) {
      if (Array.isArray(arr)) {
        const clean = arr.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 25);
        if (clean.length > 0) out[cardId] = clean;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function writePersistedMarks(
  persistenceKey: string | null | undefined,
  marks: MarksMap,
  storage: MarksStorageLike | null = defaultMarksStorage(),
): void {
  if (!persistenceKey || !storage) return;
  try {
    const fullKey = `${MARKS_STORAGE_PREFIX}${persistenceKey}`;
    storage.setItem(fullKey, JSON.stringify(marks));
    const rawIndex = storage.getItem(MARKS_INDEX_KEY);
    const index: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]).filter((k) => typeof k === "string") : [];
    const nextIndex = [persistenceKey, ...index.filter((k) => k !== persistenceKey)];
    while (nextIndex.length > MAX_PERSISTED_SESSIONS) {
      const evicted = nextIndex.pop();
      if (evicted) storage.removeItem(`${MARKS_STORAGE_PREFIX}${evicted}`);
    }
    storage.setItem(MARKS_INDEX_KEY, JSON.stringify(nextIndex));
  } catch {
    // Ignore storage quota errors
  }
}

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

/** Progress against called numbers only, keyed by the card's called-number signature. */
const progressCache = new Map<string, CartelaPatternEvaluation>();
const PROGRESS_CACHE_LIMIT = 600;

function evaluateCalledProgress(
  cartelaId: string,
  cells: readonly (number | null)[],
  calledKey: string,
  calledNumbers: ReadonlySet<number>,
  rule: GameRuleType,
): CartelaPatternEvaluation {
  const key = `${rule}:${cartelaId}:${calledKey}`;
  const hit = progressCache.get(key);
  if (hit) return hit;
  const indices = new Set<number>([FREE_CELL_INDEX]);
  cells.forEach((n, idx) => {
    if (n !== null && calledNumbers.has(n)) indices.add(idx);
  });
  const result = evaluateCartelaRule(cartelaId, indices, rule);
  if (progressCache.size >= PROGRESS_CACHE_LIMIT) progressCache.clear();
  progressCache.set(key, result);
  return result;
}

export interface CalledProgress extends CartelaPatternEvaluation {
  /** Called cells on the card, including FREE. */
  markedCount: number;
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
  persistenceKey?: string | null,
) {
  const [marks, dispatch] = useReducer(marksReducer, persistenceKey, (key) =>
    readPersistedMarks(key),
  );

  useEffect(() => {
    if (persistenceKey) writePersistedMarks(persistenceKey, marks);
  }, [persistenceKey, marks]);

  const cellsById = useMemo(() => {
    const map = new Map<string, readonly (number | null)[]>();
    cartelas.forEach((c) => map.set(c.id, flattenCartelaMatrix(c.matrix)));
    return map;
  }, [cartelas]);

  useEffect(() => {
    if (autoMarkEnabled) dispatch({ type: "autoMark", cells: cellsById, called: calledNumbers });
  }, [autoMarkEnabled, cellsById, calledNumbers]);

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

  const evaluations = useMemo(
    () =>
      cartelas.map((cartela) => {
        const calledKey = calledOnCardKeys.get(cartela.id) ?? "";
        const progress = evaluateCalledProgress(
          cartela.id,
          cellsById.get(cartela.id) ?? [],
          calledKey,
          calledNumbers,
          rule,
        );
        const cardMarks = marks[cartela.id] ?? EMPTY_MARKS;
        const evalResult = evaluateCached(cartela.id, cardMarks, rule);
        return {
          cartela,
          marks: cardMarks,
          evalResult,
          // Sorting follows the player's dabs; BINGO readiness (`progress`) follows called numbers.
          sort: {
            hasLocalPatternComplete: evalResult.hasLocalPatternComplete,
            isOneAway: evalResult.isOneAway,
            missingCellCount: evalResult.missingCellCount,
            completedClassicLineCount: evalResult.completedClassicLineCount,
            markedCount: cardMarks.filter((i) => i !== FREE_CELL_INDEX).length + 1,
          },
          progress: {
            ...progress,
            markedCount: (calledKey ? calledKey.split(",").length : 0) + 1,
          } satisfies CalledProgress,
        };
      }),
    [cartelas, marks, rule, calledOnCardKeys, cellsById, calledNumbers],
  );

  const toggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => dispatch({ type: "toggle", cartelaId, cellIndex }),
    [],
  );
  return { evaluations, cellsById, calledOnCardKeys, toggleMark };
}

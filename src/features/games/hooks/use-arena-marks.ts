"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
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

/**
 * Results are cached by marks-array identity (plus rule and lookahead), so only
 * cartelas whose marks changed re-evaluate. Arrays below are kept stable per card.
 */
const evaluationCache = new WeakMap<readonly number[], Map<string, CartelaPatternEvaluation>>();

function evaluateCached(
  cartelaId: string,
  marks: readonly number[],
  rule: GameRuleType,
  lookahead = true,
): CartelaPatternEvaluation {
  let byKey = evaluationCache.get(marks);
  if (!byKey) {
    byKey = new Map();
    evaluationCache.set(marks, byKey);
  }
  const key = `${rule}:${cartelaId}:${lookahead ? 1 : 0}`;
  let result = byKey.get(key);
  if (!result) {
    const set = new Set(marks);
    set.add(FREE_CELL_INDEX);
    result = evaluateCartelaRule(cartelaId, set, rule, { lookahead });
    byKey.set(key, result);
  }
  return result;
}

/** Called-cell indices per card, one stable array per (card, called-numbers signature). */
const calledCellsCache = new Map<string, { key: string; cells: readonly number[] }>();
/** Auto-mark display (called ∪ manual) per card, stable while its inputs are unchanged. */
const unionCache = new Map<string, { called: readonly number[]; manual: readonly number[]; marks: readonly number[] }>();
const CARD_CACHE_LIMIT = 2_000;

function trimCache(cache: Map<string, unknown>): void {
  if (cache.size > CARD_CACHE_LIMIT) cache.clear();
}

function calledCellsFor(
  cartelaId: string,
  cells: readonly (number | null)[],
  calledKey: string,
  calledNumbers: ReadonlySet<number>,
): readonly number[] {
  const hit = calledCellsCache.get(cartelaId);
  if (hit && hit.key === calledKey) return hit.cells;
  const out: number[] = [];
  cells.forEach((n, idx) => {
    if (n !== null && calledNumbers.has(n)) out.push(idx);
  });
  const value = out.length === 0 ? EMPTY_MARKS : out;
  trimCache(calledCellsCache);
  calledCellsCache.set(cartelaId, { key: calledKey, cells: value });
  return value;
}

/** Called cells plus the player's own dabs; the called array itself when dabs add nothing. */
function autoMarksFor(cartelaId: string, called: readonly number[], manual: readonly number[]): readonly number[] {
  if (manual.length === 0 || manual.every((i) => called.includes(i))) return called;
  const hit = unionCache.get(cartelaId);
  if (hit && hit.called === called && hit.manual === manual) return hit.marks;
  const marks = [...called, ...manual.filter((i) => !called.includes(i))];
  trimCache(unionCache);
  unionCache.set(cartelaId, { called, manual, marks });
  return marks;
}

export interface CalledProgress extends CartelaPatternEvaluation {
  /** Called cells on the card, including FREE. */
  markedCount: number;
}

interface MarkableCartela {
  id: string;
  matrix: number[][];
}

const PERSIST_DEBOUNCE_MS = 800;

/**
 * Per-card marks and pattern progress for the live arena.
 *
 * With auto-mark on, the displayed marks are derived during render (called cells ∪
 * the player's own dabs) instead of a second state update after every ball: one
 * render per ball, no "called → marked" flicker, and the called-number evaluation is
 * reused when the dabs add nothing. Only the player's own dabs are stored/persisted.
 */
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

  // Persist off the hot path: debounced, and flushed when the webview is hidden/closed.
  const pendingWrite = useRef<{ key: string; marks: MarksMap } | null>(null);
  useEffect(() => {
    if (!persistenceKey) return;
    pendingWrite.current = { key: persistenceKey, marks };
    const id = setTimeout(() => {
      const pending = pendingWrite.current;
      pendingWrite.current = null;
      if (pending) writePersistedMarks(pending.key, pending.marks);
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [persistenceKey, marks]);
  useEffect(() => {
    const flush = () => {
      const pending = pendingWrite.current;
      pendingWrite.current = null;
      if (pending) writePersistedMarks(pending.key, pending.marks);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const cellsById = useMemo(() => {
    const map = new Map<string, readonly (number | null)[]>();
    cartelas.forEach((c) => map.set(c.id, flattenCartelaMatrix(c.matrix)));
    return map;
  }, [cartelas]);

  // Turning auto-mark off keeps what was on the cards: absorb the called cells once.
  const autoMarkRef = useRef(autoMarkEnabled);
  useEffect(() => {
    if (autoMarkRef.current && !autoMarkEnabled) {
      dispatch({ type: "autoMark", cells: cellsById, called: calledNumbers });
    }
    autoMarkRef.current = autoMarkEnabled;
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
        const called = calledCellsFor(cartela.id, cellsById.get(cartela.id) ?? [], calledKey, calledNumbers);
        const manual = marks[cartela.id] ?? EMPTY_MARKS;
        const cardMarks = autoMarkEnabled ? autoMarksFor(cartela.id, called, manual) : manual;
        const evalResult = evaluateCached(cartela.id, cardMarks, rule);
        // BINGO readiness follows called numbers only; same array → same evaluation.
        const progress = cardMarks === called ? evalResult : evaluateCached(cartela.id, called, rule, false);
        return {
          cartela,
          marks: cardMarks,
          evalResult,
          // Sorting follows what's marked on the card; BINGO readiness (`progress`) follows called numbers.
          sort: {
            hasLocalPatternComplete: evalResult.hasLocalPatternComplete,
            isOneAway: evalResult.isOneAway,
            missingCellCount: evalResult.missingCellCount,
            completedClassicLineCount: evalResult.completedClassicLineCount,
            markedCount: cardMarks.filter((i) => i !== FREE_CELL_INDEX).length + 1,
          },
          progress: {
            ...progress,
            markedCount: called.length + 1,
          } satisfies CalledProgress,
        };
      }),
    [cartelas, marks, rule, calledOnCardKeys, cellsById, calledNumbers, autoMarkEnabled],
  );

  const toggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => dispatch({ type: "toggle", cartelaId, cellIndex }),
    [],
  );
  return { evaluations, cellsById, calledOnCardKeys, toggleMark };
}

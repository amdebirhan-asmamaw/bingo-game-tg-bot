import test from "node:test";
import assert from "node:assert/strict";
import {
  marksReducer,
  readPersistedMarks,
  writePersistedMarks,
  type MarksMap,
  type MarksStorageLike,
} from "../features/games/hooks/use-arena-marks";

const cells = new Map<string, (number | null)[]>([
  ["a", [1, 2, 3, null]],
  ["b", [10, 20, 30, null]],
]);

test("autoMark batches all cartelas and keeps unchanged mark arrays", () => {
  const start: MarksMap = { b: [0] };
  const next = marksReducer(start, { type: "autoMark", cells, called: new Set([2, 10]) });
  assert.deepEqual(next.a, [1]);
  assert.equal(next.b, start.b, "cartela b already had its called cell marked");
});

test("autoMark with nothing new returns the same state object", () => {
  const start: MarksMap = { a: [1] };
  assert.equal(marksReducer(start, { type: "autoMark", cells, called: new Set([2]) }), start);
});

test("toggle adds and removes a cell", () => {
  const once = marksReducer({}, { type: "toggle", cartelaId: "a", cellIndex: 3 });
  assert.deepEqual(once.a, [3]);
  assert.deepEqual(marksReducer(once, { type: "toggle", cartelaId: "a", cellIndex: 3 }).a, []);
});

test("persisted marks round-trip and evict oldest sessions past MRU cap", () => {
  const map = new Map<string, string>();
  const storage: MarksStorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };

  for (let i = 1; i <= 10; i += 1) {
    writePersistedMarks(`u1:s${i}`, { card1: [0, 12, 24] }, storage);
  }

  assert.deepEqual(readPersistedMarks("u1:s1", storage), {}, "oldest session evicted past MRU cap");
  assert.deepEqual(readPersistedMarks("u1:s2", storage), {}, "second oldest session evicted");
  assert.deepEqual(readPersistedMarks("u1:s10", storage), { card1: [0, 12, 24] });
});

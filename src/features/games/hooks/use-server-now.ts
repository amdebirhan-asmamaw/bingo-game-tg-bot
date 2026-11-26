"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { serverClock } from "../live-state-engine";

/**
 * One app-wide ticker (250ms) shared by every countdown. It only runs while at
 * least one component is subscribed, and each subscriber re-renders only when
 * its own resolution bucket changes.
 */
const TICK_MS = 250;
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let current = typeof window === "undefined" ? 0 : serverClock.getSyncedNow();

function subscribe(onChange: () => void): () => void {
  subscribers.add(onChange);
  if (!timer) {
    current = serverClock.getSyncedNow();
    timer = setInterval(() => {
      current = serverClock.getSyncedNow();
      subscribers.forEach((cb) => cb());
    }, TICK_MS);
  }
  return () => {
    subscribers.delete(onChange);
    if (subscribers.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Server-synced "now", quantised to `resolutionMs` so callers re-render at most that often. */
export function useServerNow(resolutionMs = 1000): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(current / resolutionMs) * resolutionMs,
    () => 0,
  );
}

const noopSubscribe = () => () => {};

/**
 * Whole seconds left until `iso` on the server clock (0 when past or missing).
 * The snapshot IS the seconds value, so a subscriber re-renders once per second
 * (not on every 250ms tick), and not at all without a deadline.
 */
export function useSecondsUntil(iso: string | null | undefined): number {
  const target = iso ? new Date(iso).getTime() : NaN;
  const hasTarget = Number.isFinite(target);
  return useSyncExternalStore(
    hasTarget ? subscribe : noopSubscribe,
    () => (hasTarget ? Math.max(0, Math.ceil((target - current) / 1000)) : 0),
    () => 0,
  );
}

/**
 * Re-render once when the next of `deadlines` passes (server clock), instead of
 * ticking continuously. Returns the server time at the last re-render so pure
 * resolvers (e.g. presentation phase) can use it as `nowMs`.
 */
export function useRerenderAt(deadlines: ReadonlyArray<string | null | undefined>): number {
  const [now, setNow] = useState(() => serverClock.getSyncedNow());
  const key = deadlines.join("|");

  useEffect(() => {
    const nowMs = serverClock.getSyncedNow();
    const times = key
      .split("|")
      .map((iso) => (iso ? new Date(iso).getTime() : NaN))
      .filter((ms) => Number.isFinite(ms));
    // A deadline moved into the past since the last render: refresh on the next tick.
    const missed = times.some((ms) => ms <= nowMs && ms > now);
    const upcoming = times.filter((ms) => ms > nowMs);
    if (!missed && upcoming.length === 0) return;
    const delay = missed ? 0 : Math.min(...upcoming) - nowMs + 50;
    const id = setTimeout(() => setNow(serverClock.getSyncedNow()), Math.min(delay, 2_147_000_000));
    return () => clearTimeout(id);
  }, [key, now]);

  return now;
}

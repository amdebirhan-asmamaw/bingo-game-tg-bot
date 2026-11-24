"use client";

import { useCallback, useMemo, useState } from "react";
import type { Cartela, CartelaCatalogItem } from "@/features/cartelas/cartelas.types";
import { sampleWithoutReplacement, type PickerCellState } from "@/features/cartelas/registration-rules";
import type { PickerItem } from "@/features/cartelas/components/cartela-picker-grid";
import type { SessionRegistrationState } from "../games.types";

const OWNER_STATE: Record<string, PickerCellState> = {
  ME: "mine",
  OTHER: "taken",
  RESERVED_ME: "heldByMe",
  RESERVED_OTHER: "held",
};

/** Catalog + live registration state → one picker state per card. */
export function buildPickerItems(
  catalog: readonly CartelaCatalogItem[],
  registration: SessionRegistrationState | null | undefined,
  myCartelas: readonly Cartela[],
): PickerItem[] {
  const owners = new Map<string, PickerCellState>();
  const expiresById = new Map<string, string>();
  registration?.cartelas.forEach((c) => {
    owners.set(c.cartelaId, OWNER_STATE[c.owner] ?? "taken");
    if (c.expiresAt) expiresById.set(c.cartelaId, c.expiresAt);
  });
  registration?.myCartelaIds.forEach((id) => owners.set(id, "mine"));
  myCartelas.forEach((c) => owners.set(c.cartelaId, "mine"));
  return catalog.map((c) => ({
    id: c.id,
    cartelaNumber: c.cartelaNumber,
    state: owners.get(c.id) ?? "available",
    expiresAt: expiresById.get(c.id),
  }));
}

/**
 * Selection of cartelas to register, capped at what the player may still buy.
 * Cards that stop being available (taken by someone else) drop out automatically.
 */
export function useRegistrationSelection(items: readonly PickerItem[], remaining: number) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());

  const available = useMemo(() => items.filter((i) => i.state === "available"), [items]);
  const selectedIds = useMemo(() => {
    const availableIds = new Set(available.map((i) => i.id));
    const next = new Set<string>();
    picked.forEach((id) => {
      if (availableIds.has(id) && next.size < remaining) next.add(id);
    });
    return next as ReadonlySet<string>;
  }, [picked, available, remaining]);

  const toggle = useCallback(
    (id: string) =>
      setPicked((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else if (next.size < remaining) next.add(id);
        return next;
      }),
    [remaining],
  );

  const quickPick = useCallback(
    (count: number) =>
      setPicked((prev) => {
        const room = Math.max(0, remaining - prev.size);
        const pool = available.filter((i) => !prev.has(i.id));
        const additions = sampleWithoutReplacement(pool, Math.min(count, room)).map((i) => i.id);
        return new Set([...prev, ...additions]);
      }),
    [available, remaining],
  );

  const remove = useCallback(
    (ids: readonly string[]) =>
      setPicked((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      }),
    [],
  );

  const clear = useCallback(() => setPicked(new Set()), []);

  return { selectedIds, toggle, quickPick, remove, clear };
}

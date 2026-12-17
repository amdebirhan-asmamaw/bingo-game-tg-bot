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
  const myIdsForSession = new Set<string>();
  registration?.myCartelaIds.forEach((id) => myIdsForSession.add(id));
  myCartelas.forEach((c) => myIdsForSession.add(c.cartelaId));

  const owners = new Map<string, PickerCellState>();
  const expiresById = new Map<string, string>();
  registration?.cartelas.forEach((c) => {
    // Backend includes live-locked cartelas from an active concurrent round in
    // `registeredCartelasSummary` with `owner: "ME"` while keeping `myCartelaIds`
    // scoped to this session. Map non-session `ME` locks as unavailable ("taken").
    const cellState =
      c.owner === "ME" && !myIdsForSession.has(c.cartelaId)
        ? "taken"
        : (OWNER_STATE[c.owner] ?? "taken");
    owners.set(c.cartelaId, cellState);
    if (c.expiresAt) expiresById.set(c.cartelaId, c.expiresAt);
  });
  myIdsForSession.forEach((id) => owners.set(id, "mine"));

  return catalog.map((c) => ({
    id: c.id,
    cartelaNumber: c.cartelaNumber,
    state: owners.get(c.id) ?? "available",
    expiresAt: expiresById.get(c.id),
  }));
}

export interface RegistrationPanelDraft {
  selectMode: boolean;
  searchQuery: string;
  selectedIds: string[];
}

const registrationDrafts = new Map<string, RegistrationPanelDraft>();

export function readRegistrationDraft(sessionId: string): RegistrationPanelDraft | null {
  return registrationDrafts.get(sessionId) ?? null;
}

export function writeRegistrationDraft(sessionId: string, draft: RegistrationPanelDraft): void {
  if (!draft.selectMode && !draft.searchQuery && draft.selectedIds.length === 0) {
    registrationDrafts.delete(sessionId);
    return;
  }
  registrationDrafts.set(sessionId, draft);
}

export function clearRegistrationDraft(sessionId: string): void {
  registrationDrafts.delete(sessionId);
}

export type ToggleOutcome = "added" | "removed" | "capped" | "unavailable";

/**
 * Local selection of cartelas to register (mobile: no server hold until Register),
 * capped at `cap` = min(per-player remaining, affordable). Cards that stop being
 * available drop out, and stale ids never count against the cap.
 */
export function useRegistrationSelection(
  items: readonly PickerItem[],
  cap: number,
  initialPickedIds?: readonly string[] | null,
) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(initialPickedIds ?? []));

  const availableIds = useMemo(
    () => new Set(items.filter((i) => i.state === "available").map((i) => i.id)),
    [items],
  );
  const selectedIds = useMemo(() => {
    const next = new Set<string>();
    picked.forEach((id) => {
      if (availableIds.has(id) && next.size < cap) next.add(id);
    });
    return next as ReadonlySet<string>;
  }, [picked, availableIds, cap]);

  /** Toggle from the cleaned selection; reports why an add was refused. */
  const toggle = useCallback(
    (id: string): ToggleOutcome => {
      if (selectedIds.has(id)) {
        const next = new Set(selectedIds);
        next.delete(id);
        setPicked(next);
        return "removed";
      }
      if (!availableIds.has(id)) return "unavailable";
      if (selectedIds.size >= cap) return "capped";
      setPicked(new Set([...selectedIds, id]));
      return "added";
    },
    [selectedIds, availableIds, cap],
  );

  const quickPick = useCallback(
    (count: number) => {
      const room = Math.max(0, cap - selectedIds.size);
      const pool = items.filter((i) => i.state === "available" && !selectedIds.has(i.id));
      const additions = sampleWithoutReplacement(pool, Math.min(count, room)).map((i) => i.id);
      setPicked(new Set([...selectedIds, ...additions]));
    },
    [items, selectedIds, cap],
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

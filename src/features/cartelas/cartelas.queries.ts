import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { scheduleInvalidation } from "@/features/games/invalidation-batcher";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { liveStaleTime } from "@/lib/tanstack-query/live-stale-time";
import { cartelasApi, type RegistrationPaymentSource } from "./cartelas.api";
import type { BulkRegistrationResult, Cartela } from "./cartelas.types";

export const cartelaKeys = {
  all: ["cartelas"] as const,
  myCartelas: (sessionId: string) => [...cartelaKeys.all, "my", sessionId] as const,
  catalog: () => [...cartelaKeys.all, "catalog"] as const,
  board: (cartelaId: string) => [...cartelaKeys.all, "board", cartelaId] as const,
  sessionBoard: (cartelaId: string, sessionId?: string) =>
    [...cartelaKeys.all, "board", cartelaId, sessionId ?? null] as const,
};

/** One cartela's board (immutable): shared by the bulk review, history and previews. */
export function useCartelaBoardQuery(cartelaId: string | null | undefined, sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: cartelaKeys.sessionBoard(cartelaId ?? "", sessionId),
    queryFn: () => cartelasApi.getBoard(cartelaId!, sessionId),
    enabled: Boolean(cartelaId) && enabled,
    staleTime: 10 * 60_000,
  });
}

export function useMyCartelas(sessionId?: string) {
  const { data: session, status } = useSession();
  const isSocketConnected = useSocketConnected();
  const isEnabled =
    status === "authenticated" &&
    Boolean(session?.authenticated) &&
    !session?.error &&
    Boolean(sessionId);

  return useQuery({
    queryKey: cartelaKeys.myCartelas(sessionId || ""),
    queryFn: () => cartelasApi.getMyCartelas(sessionId!),
    enabled: isEnabled,
    staleTime: liveStaleTime(isSocketConnected, 2000),
  });
}

/** The catalog is static for the app's lifetime: load once, keep forever. */
export function useCartelaCatalog() {
  return useQuery({
    queryKey: cartelaKeys.catalog(),
    queryFn: () => cartelasApi.getCatalog(),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

function mergeCartelas(current: Cartela[] | undefined, incoming: Cartela[]): Cartela[] {
  const byId = new Map((current ?? []).map((c) => [c.id, c]));
  incoming.forEach((c) => byId.set(c.id, c));
  return [...byId.values()].sort((a, b) => a.cartelaNumber - b.cartelaNumber);
}

import type { OperationsSnapshot, SessionRegistrationState } from "@/features/games/games.types";

/**
 * Write a confirmed registration into the cache without letting an older in-flight
 * `/my-cartelas` response overwrite it: cancel first, write, then refetch fresh.
 */
export async function commitRegisteredCartelas(
  queryClient: QueryClient,
  sessionId: string,
  update: { replaceWith?: Cartela[] | null; add?: Cartela[] },
): Promise<void> {
  const key = cartelaKeys.myCartelas(sessionId);
  await queryClient.cancelQueries({ queryKey: key });
  queryClient.setQueryData<Cartela[]>(key, (current) =>
    update.replaceWith ? mergeCartelas([], update.replaceWith) : mergeCartelas(current, update.add ?? []),
  );

  // Optimistically fold my new cartelas into registration-state and operations count
  // so prize/reg stats and "Yours" cells reflect my registration immediately.
  const addedCards = update.add ?? update.replaceWith ?? [];
  if (addedCards.length > 0) {
    let addedDelta = 0;
    queryClient.setQueryData<SessionRegistrationState>(
      ["games", "registration-state", sessionId],
      (prev) => {
        if (!prev) return prev;
        const myIds = new Set(prev.myCartelaIds);
        const cartelasMap = new Map(prev.cartelas.map((c) => [c.cartelaId, c]));
        for (const card of addedCards) {
          if (!myIds.has(card.cartelaId)) {
            addedDelta += 1;
            myIds.add(card.cartelaId);
          }
          cartelasMap.set(card.cartelaId, {
            cartelaId: card.cartelaId,
            cartelaNumber: card.cartelaNumber,
            owner: "ME",
            status: "REGISTERED",
          });
        }
        return {
          ...prev,
          cartelas: [...cartelasMap.values()].sort((a, b) => a.cartelaNumber - b.cartelaNumber),
          myCartelaIds: [...myIds],
          registeredCartelasCount: prev.registeredCartelasCount + addedDelta,
        };
      },
    );
    if (addedDelta > 0) {
      queryClient.setQueryData<OperationsSnapshot>(["games", "operations", "current"], (ops) => {
        if (!ops) return ops;
        const patchCount = (g: OperationsSnapshot["liveGame"]): OperationsSnapshot["liveGame"] =>
          g && g.id === sessionId
            ? {
                ...g,
                registeredCartelasCount: (g.registeredCartelasCount ?? g.registeredCount ?? 0) + addedDelta,
                registeredCount: (g.registeredCartelasCount ?? g.registeredCount ?? 0) + addedDelta,
              }
            : g;
        return {
          ...ops,
          liveGame: patchCount(ops.liveGame),
          checkingGame: patchCount(ops.checkingGame),
          registrationOpenGame: patchCount(ops.registrationOpenGame),
        };
      });
    }
  }

  // Batched with the `my_cartela_registered` socket burst that follows, so the
  // same keys are not fetched again by the arena and big-game listeners.
  scheduleInvalidation(queryClient, [
    key,
    ["wallet"],
    ["games", "operations", "current"],
    ["games", "session", sessionId],
    ["games", "registration-state", sessionId],
    ["games", "big-game", "current"],
  ]);
}

export function useRegisterCartelaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      slotId,
      cartelaId,
      paymentSource,
    }: {
      sessionId: string;
      slotId?: string | null;
      cartelaId: string;
      paymentSource?: RegistrationPaymentSource;
    }) => cartelasApi.registerCartela(sessionId, cartelaId, paymentSource, slotId),
    onSuccess: (cartela, vars) => commitRegisteredCartelas(queryClient, vars.sessionId, { add: [cartela] }),
  });
}

export function useBulkRegisterMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      slotId,
      cartelas,
      paymentSource,
    }: {
      sessionId: string;
      slotId: string;
      cartelas: Array<{ cartelaId: string; cartelaNumber: number }>;
      paymentSource?: RegistrationPaymentSource;
    }): Promise<BulkRegistrationResult> => cartelasApi.registerBulk(slotId, cartelas, paymentSource),
    onSuccess: (result, vars) =>
      commitRegisteredCartelas(queryClient, vars.sessionId, {
        replaceWith: result.myCartelas,
        add: result.registered,
      }),
  });
}

export function useBulkReserveMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      slotId,
      cartelaIds,
      numberById,
    }: {
      sessionId: string;
      slotId?: string | null;
      cartelaIds: string[];
      numberById?: ReadonlyMap<string, number>;
    }) =>
      slotId
        ? cartelasApi.reserveBulkBySlot(slotId, cartelaIds, numberById)
        : cartelasApi.reserveBulkBySession(sessionId, cartelaIds, numberById),
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["games", "registration-state", vars.sessionId] });
    },
  });
}

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { cartelasApi, type RegistrationPaymentSource } from "./cartelas.api";

export const cartelaKeys = {
  all: ["cartelas"] as const,
  myCartelas: (sessionId: string) => [...cartelaKeys.all, "my", sessionId] as const,
  catalog: (search = "", shuffleSeed = 0) =>
    [...cartelaKeys.all, "catalog", search, shuffleSeed] as const,
  board: (cartelaId: string) => [...cartelaKeys.all, "board", cartelaId] as const,
};

export function useMyCartelas(sessionId?: string) {
  const { data: session, status } = useSession();
  const isEnabled =
    status === "authenticated" &&
    Boolean(session?.authenticated) &&
    Boolean(sessionId);

  return useQuery({
    queryKey: cartelaKeys.myCartelas(sessionId || ""),
    queryFn: () => cartelasApi.getMyCartelas(sessionId!),
    enabled: isEnabled,
    staleTime: 2000,
  });
}

export function useCatalogCartelas(options: {
  search?: string;
  shuffleSeed?: number;
  pageSize?: number;
  enabled?: boolean;
} = {}) {
  const search = (options.search ?? "").trim();
  const shuffleSeed = options.shuffleSeed ?? 0;
  const pageSize = options.pageSize ?? 200;

  return useInfiniteQuery({
    queryKey: cartelaKeys.catalog(search, shuffleSeed),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      cartelasApi.getCatalogCartelas({
        limit: pageSize,
        cursor: pageParam,
        search: search || undefined,
        shuffle: shuffleSeed > 0 && !search,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: options.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useRegisterCartelaMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
      slotId,
      cartelas,
      cartelaIds,
      cartelaId,
      paymentSource = "MONEY_WALLET",
    }: {
      sessionId?: string;
      slotId?: string;
      cartelas?: Array<{ cartelaId: string; cartelaNumber: number }>;
      cartelaIds?: string[];
      cartelaId?: string;
      paymentSource?: RegistrationPaymentSource;
    }) => {
      // 1. Bulk atomic registration when real slotId and cartelas list are provided
      if (slotId && cartelas && cartelas.length > 0) {
        return cartelasApi.registerSlotCartelasBulk(slotId, cartelas, paymentSource);
      }

      // 2. Single slot-level registration (when no sessionId yet)
      const ids = cartelaIds || (cartelaId ? [cartelaId] : []);
      if (!sessionId && slotId && ids.length === 1) {
        return cartelasApi.registerSlotCartela(slotId, ids[0], paymentSource);
      }

      if (!sessionId) {
        throw new Error("Missing session or slot identifier for registration");
      }

      // 3. Single or sequential session-level registration
      if (ids.length === 1) {
        return cartelasApi.registerCartela(sessionId, ids[0], paymentSource);
      }

      const registered = [];
      const failures = [];
      for (const id of ids) {
        try {
          const res = await cartelasApi.registerCartela(sessionId, id, paymentSource);
          registered.push(...res.cartelas);
        } catch (err) {
          failures.push({
            cartelaId: id,
            reason: err instanceof Error ? err.message : "Failed to register cartela",
          });
        }
      }
      return {
        success: registered.length > 0 && failures.length === 0,
        registeredCount: registered.length,
        cartelas: registered,
        failures,
      };
    },
    onSuccess: (_, variables) => {
      if (variables.sessionId) {
        void queryClient.invalidateQueries({
          queryKey: cartelaKeys.myCartelas(variables.sessionId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
      void queryClient.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

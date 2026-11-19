import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { cartelasApi } from "./cartelas.api";

export const cartelaKeys = {
  all: ["cartelas"] as const,
  myCartelas: (sessionId: string) => [...cartelaKeys.all, "my", sessionId] as const,
  available: (sessionId?: string) => [...cartelaKeys.all, "available", sessionId] as const,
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

export function useAvailableCartelas(sessionId?: string) {
  return useQuery({
    queryKey: cartelaKeys.available(sessionId),
    queryFn: () => cartelasApi.getAvailableCartelas(sessionId),
    staleTime: 5000,
  });
}

export function useRegisterCartelaMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      sessionId,
      cartelaIds,
      cartelaId,
    }: {
      sessionId: string;
      cartelaIds?: string[];
      cartelaId?: string;
    }) => {
      const ids = cartelaIds || (cartelaId ? [cartelaId] : []);
      const results = [];
      for (const id of ids) {
        const res = await cartelasApi.registerCartela(sessionId, id);
        results.push(res);
      }
      return results;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(variables.sessionId) });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

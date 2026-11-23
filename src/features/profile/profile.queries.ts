"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-context";
import { authKeys } from "@/features/auth/auth.queries";
import { profileApi } from "./profile.api";

export const profileKeys = {
  all: ["profile"] as const,
  me: () => [...profileKeys.all, "me"] as const,
};

export function useProfileQuery() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: () => profileApi.getProfile(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

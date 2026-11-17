import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authApi } from "./auth.api";
import { tokenStorage } from "@/lib/auth/token-storage";

export const authKeys = {
  all: ["auth"] as const,
  currentUser: () => [...authKeys.all, "current-user"] as const,
};

export function useCurrentUser() {
  const token = tokenStorage.getAccessToken();

  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: () => authApi.getMe(),
    enabled: Boolean(token),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}

export function useTelegramAuthMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (initData?: string) => authApi.telegramStart(initData),
    onSuccess: (data) => {
      if (data.status === "authenticated") {
        queryClient.setQueryData(authKeys.currentUser(), data.user);
      }
    },
  });
}

export function useRequestTelegramOtpMutation() {
  return useMutation({
    mutationFn: ({ ticket, phoneNumber }: { ticket: string; phoneNumber: string }) =>
      authApi.requestTelegramOtp(ticket, phoneNumber),
  });
}

export function useCompleteTelegramAuthMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      ticket,
      phoneNumber,
      otp,
    }: {
      ticket: string;
      phoneNumber: string;
      otp: string;
    }) => authApi.completeTelegramAuth(ticket, phoneNumber, otp),
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.currentUser(), data.user);
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(currentPassword, newPassword),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    },
  });
}

export function useRequestSetPasswordOtpMutation() {
  return useMutation({
    mutationFn: () => authApi.requestSetPasswordOtp(),
  });
}

export function useSetPasswordMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ otp, newPassword }: { otp: string; newPassword: string }) =>
      authApi.setPassword(otp, newPassword),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    },
  });
}

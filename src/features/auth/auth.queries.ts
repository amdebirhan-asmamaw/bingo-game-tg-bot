import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authApi } from "./auth.api";
import { tokenStorage } from "@/lib/auth/token-storage";
import {
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
} from "./auth.types";

export const authKeys = {
  all: ["auth"] as const,
  currentUser: () => [...authKeys.all, "current-user"] as const,
};

export function useCurrentUser(accessTokenProp?: string | null) {
  const token = accessTokenProp !== undefined ? accessTokenProp : tokenStorage.getAccessToken();

  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: () => authApi.getMe(),
    enabled: Boolean(token),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (credentials: LoginCredentials) => authApi.login(credentials),
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.currentUser(), data.user);
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["cartelas"] });
      queryClient.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useRequestRegisterOtpMutation() {
  return useMutation({
    mutationFn: (phoneNumber: string) => authApi.requestRegisterOtp(phoneNumber),
  });
}

export function useRegisterMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (credentials: RegisterCredentials) => authApi.register(credentials),
    onSuccess: (data) => {
      queryClient.setQueryData(authKeys.currentUser(), data.user);
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["cartelas"] });
      queryClient.invalidateQueries({ queryKey: ["games"] });
    },
  });
}

export function useRequestPasswordResetOtpMutation() {
  return useMutation({
    mutationFn: (phoneNumber: string) => authApi.requestPasswordResetOtp(phoneNumber),
  });
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: (credentials: ResetPasswordCredentials) => authApi.resetPassword(credentials),
  });
}

export function useTelegramAuthMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (initData?: string) => authApi.telegramStart(initData),
    onSuccess: (data) => {
      if (data.status === "authenticated") {
        queryClient.setQueryData(authKeys.currentUser(), data.user);
        queryClient.invalidateQueries({ queryKey: ["wallet"] });
        queryClient.invalidateQueries({ queryKey: ["cartelas"] });
        queryClient.invalidateQueries({ queryKey: ["games"] });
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
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["cartelas"] });
      queryClient.invalidateQueries({ queryKey: ["games"] });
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

export function useLogoutMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.clear();
    },
  });
}

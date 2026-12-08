import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { authApi } from "./auth.api";
import {
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
} from "./auth.types";

/**
 * Wallet, cartelas and games depend on who is signed in: refetch them after any
 * auth change. Raw prefixes (`walletKeys.all` / `cartelaKeys.all` / `gameKeys.all`)
 * because importing those factories here would create an import cycle.
 */
function invalidateUserScopedData(queryClient: QueryClient): void {
  for (const queryKey of [["wallet"], ["cartelas"], ["games"]]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export const authKeys = {
  all: ["auth"] as const,
  currentUser: () => [...authKeys.all, "current-user"] as const,
  sessions: () => [...authKeys.all, "sessions"] as const,
};

export function useCurrentUser() {
  const { data: session, status } = useSession();
  const isSessionAuthenticated =
    status === "authenticated" &&
    Boolean(session?.authenticated) &&
    !session?.error;

  return useQuery({
    queryKey: authKeys.currentUser(),
    queryFn: () => authApi.getMe(),
    enabled: isSessionAuthenticated,
    initialData: isSessionAuthenticated ? session?.user : undefined,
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
      invalidateUserScopedData(queryClient);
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
      invalidateUserScopedData(queryClient);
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
        invalidateUserScopedData(queryClient);
      }
    },
  });
}

export function useTelegramContactMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      ticket,
      contactResponse,
      password,
    }: {
      ticket: string;
      contactResponse?: string;
      password?: string;
    }) => authApi.completeTelegramWithContact(ticket, contactResponse, password),
    onSuccess: (data) => {
      if (data.status === "authenticated") {
        queryClient.setQueryData(authKeys.currentUser(), data.user);
        invalidateUserScopedData(queryClient);
      }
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

export function useSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: authKeys.sessions(),
    queryFn: () => authApi.getSessions(),
    enabled,
    staleTime: 30_000,
  });
}

export function useRevokeSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => authApi.revokeSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
    },
  });
}

export function useLogoutOtherSessionsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.logoutOtherSessions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions() });
    },
  });
}

export function useUnlinkTelegramMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.unlinkTelegram(),
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.currentUser(), user);
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
    },
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (telegramUserId?: number | string | null) => authApi.logout(telegramUserId),
    onSuccess: () => {
      queryClient.setQueryData(authKeys.currentUser(), null);
      queryClient.clear();
    },
  });
}

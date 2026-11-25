import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { authApi } from "./auth.api";
import {
  LoginCredentials,
  RegisterCredentials,
  ResetPasswordCredentials,
} from "./auth.types";

export const authKeys = {
  all: ["auth"] as const,
  currentUser: () => [...authKeys.all, "current-user"] as const,
  sessions: () => [...authKeys.all, "sessions"] as const,
};

function invalidateUserScopedQueries(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["wallet"] });
  void queryClient.invalidateQueries({ queryKey: ["cartelas"] });
  void queryClient.invalidateQueries({ queryKey: ["games"] });
  void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  void queryClient.invalidateQueries({ queryKey: ["support"] });
  void queryClient.invalidateQueries({ queryKey: ["settings"] });
  void queryClient.invalidateQueries({ queryKey: ["history"] });
}

export function useCurrentUser() {
  const { data: session, status } = useSession();
  const isSessionAuthenticated =
    status === "authenticated" && Boolean(session?.authenticated);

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
      invalidateUserScopedQueries(queryClient);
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
      invalidateUserScopedQueries(queryClient);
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
        invalidateUserScopedQueries(queryClient);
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
      invalidateUserScopedQueries(queryClient);
    },
  });
}

export function useChangePasswordMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(currentPassword, newPassword),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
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
  const { update: updateSession } = useSession();

  return useMutation({
    mutationFn: ({ otp, newPassword }: { otp: string; newPassword: string }) =>
      authApi.setPassword(otp, newPassword),
    onSuccess: async () => {
      try {
        const freshUser = await authApi.getMe();
        queryClient.setQueryData(authKeys.currentUser(), freshUser);
        await updateSession({ user: freshUser });
      } catch {
        void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
      }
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

export function useStartTelegramLinkChallengeMutation() {
  const queryClient = useQueryClient();
  const { update: updateSession } = useSession();

  return useMutation({
    mutationFn: (initData: string) => authApi.startTelegramLinkChallenge(initData),
    onSuccess: async (res) => {
      if (res.status === "already_linked" && res.user) {
        queryClient.setQueryData(authKeys.currentUser(), res.user);
        await updateSession({ user: res.user });
      }
    },
  });
}

export function useUnlinkTelegramMutation() {
  const queryClient = useQueryClient();
  const { update: updateSession } = useSession();

  return useMutation({
    mutationFn: () => authApi.unlinkTelegram(),
    onSuccess: async (user) => {
      queryClient.setQueryData(authKeys.currentUser(), user);
      await updateSession({ user });
      void queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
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

"use client";

import React, { ReactNode } from "react";
import { SessionProvider } from "next-auth/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/tanstack-query/get-query-client";
import { TmaProvider } from "@/lib/telegram/tma-provider";
import { ThemeProvider } from "./theme-provider";
import { SocketProvider } from "@/lib/socket/socket-provider";
import { Toaster } from "sonner";

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  const queryClient = getQueryClient();

  // Tokens refresh on 401 (token route); refetching the session on every focus is wasted work.
  return (
    <SessionProvider refetchOnWindowFocus={false}>
      <QueryClientProvider client={queryClient}>
        <TmaProvider>
          <ThemeProvider>
            <SocketProvider>
              {children}
              <Toaster richColors position="top-center" />
            </SocketProvider>
          </ThemeProvider>
        </TmaProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}

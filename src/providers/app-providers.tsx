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

  return (
    <SessionProvider refetchOnWindowFocus>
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

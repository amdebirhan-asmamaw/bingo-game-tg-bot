"use client";

import React, { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { getQueryClient } from "@/lib/tanstack-query/get-query-client";
import { TmaProvider } from "@/lib/telegram/tma-provider";
import { SocketProvider } from "@/lib/socket/socket-provider";
import { I18nProvider } from "@/lib/i18n/i18n-provider";
import { Toaster } from "sonner";

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <TmaProvider>
        <SocketProvider>
          <I18nProvider>
            {children}
            <Toaster richColors position="top-center" />
          </I18nProvider>
        </SocketProvider>
      </TmaProvider>
    </QueryClientProvider>
  );
}

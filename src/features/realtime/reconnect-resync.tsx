"use client";

import { useEffect } from "react";
import { notifyManager, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import { gameKeys } from "@/features/games/games.queries";
import { notificationKeys } from "@/features/notifications/notifications.queries";
import { settingsKeys } from "@/features/settings/settings.queries";
import { supportKeys } from "@/features/support/support.queries";
import { walletKeys } from "@/features/wallet/wallet.queries";
import { socketService } from "@/lib/socket/socket-service";

/** Everything a missed socket event could have changed while offline. */
const RESYNC_KEYS: readonly QueryKey[] = [
  gameKeys.all,
  cartelaKeys.all,
  walletKeys.all,
  notificationKeys.broadcasts(),
  settingsKeys.featureSettings(),
  supportKeys.all,
];

/** Telegram resumes often reconnect in bursts: one resync per burst. */
const RESYNC_DEBOUNCE_MS = 300;

/**
 * The single reconnect resync for the app (mount once in the shell). Replaces one
 * handler per feature that each fired on every reconnect and refetched overlapping
 * keys (cancelling each other's in-flight requests). Only queries in use refetch.
 */
export function ReconnectResync(): null {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = socketService.onReconnect(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        notifyManager.batch(() => {
          RESYNC_KEYS.forEach((queryKey) => {
            void queryClient.invalidateQueries({ queryKey, refetchType: "active" });
          });
        });
      }, RESYNC_DEBOUNCE_MS);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [queryClient]);

  return null;
}

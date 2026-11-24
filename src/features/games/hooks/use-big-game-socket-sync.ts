"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { socketService } from "@/lib/socket/socket-service";
import { gameKeys } from "../games.queries";

interface SocketPayload {
  category?: string;
  isBigGame?: boolean;
  sessionId?: string;
  id?: string;
  slotId?: string;
  gameSlotId?: string;
  gameSlot?: { id?: string; category?: string };
}

function touchesBigGame(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return true;
  const p = payload as SocketPayload;
  const category = (p.category ?? p.gameSlot?.category ?? "").toUpperCase();
  if (category === "BIG_GAME" || p.isBigGame === true) return true;
  return false;
}

/**
 * Subscribes to real-time structural socket events and triggers debounced
 * invalidation of the Big Game query, matching Flutter mobile's
 * `CurrentBigGameNotifier`.
 */
export function useBigGameSocketSync(): void {
  const queryClient = useQueryClient();
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const invalidate = (immediate = false) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const execute = () => {
        void queryClient.invalidateQueries({ queryKey: gameKeys.bigGame() });
      };

      if (immediate) {
        execute();
      } else {
        debounceTimerRef.current = setTimeout(execute, 300);
      }
    };

    const handleStructural = (data: unknown) => {
      if (touchesBigGame(data)) {
        invalidate(false);
      }
    };

    const handleCancelled = (data: unknown) => {
      if (touchesBigGame(data)) {
        invalidate(true);
      }
    };

    const events = [
      "game:status_changed",
      "game:operation_updated",
      "game:finished",
      "session:cartelas_updated",
      "session:prize_updated",
      "slot:status_changed",
    ];

    const unsubs = events.map((event) => socketService.on(event, handleStructural));
    unsubs.push(socketService.on("game:cancelled", handleCancelled));

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      unsubs.forEach((unsub) => unsub());
    };
  }, [queryClient]);
}

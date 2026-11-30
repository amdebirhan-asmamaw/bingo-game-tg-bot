"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { socketService } from "@/lib/socket/socket-service";
import { parseOperationUpdated } from "@/lib/socket/socket-payloads";
import { CHEAP_OPERATION_REASONS, gameKeys } from "../games.queries";

interface SocketPayload {
  category?: string;
  isBigGame?: boolean;
  sessionId?: string;
  gameSessionId?: string;
  id?: string;
  slotId?: string;
  gameSlotId?: string;
  gameSlot?: { id?: string; category?: string };
}

export interface BigGameTrackedIds {
  sessionIds?: ReadonlySet<string>;
  slotIds?: ReadonlySet<string>;
}

export function touchesBigGame(
  payload: unknown,
  tracked?: BigGameTrackedIds,
): boolean {
  if (!payload || typeof payload !== "object") return true;
  const p = payload as SocketPayload;
  const category = (p.category ?? p.gameSlot?.category ?? "").toUpperCase();
  if (category === "BIG_GAME" || p.isBigGame === true) return true;

  const sessionId = p.sessionId ?? p.gameSessionId ?? p.id;
  if (sessionId && tracked?.sessionIds?.has(sessionId)) return true;

  const slotId = p.slotId ?? p.gameSlotId ?? p.gameSlot?.id;
  if (slotId && tracked?.slotIds?.has(slotId)) return true;

  return false;
}

/**
 * Subscribes to real-time structural socket events and triggers debounced
 * invalidation of Big Game and operations queries, matching Flutter mobile's
 * `CurrentBigGameNotifier`.
 */
export function useBigGameSocketSync(trackedIds?: {
  sessionIds?: readonly string[];
  slotIds?: readonly string[];
}): void {
  const queryClient = useQueryClient();
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const trackedRef = useRef<BigGameTrackedIds>({
    sessionIds: new Set(),
    slotIds: new Set(),
  });

  useEffect(() => {
    trackedRef.current = {
      sessionIds: new Set((trackedIds?.sessionIds ?? []).filter(Boolean)),
      slotIds: new Set((trackedIds?.slotIds ?? []).filter(Boolean)),
    };
  }, [trackedIds]);

  useEffect(() => {
    const invalidate = (immediate = false) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const execute = () => {
        void queryClient.invalidateQueries({ queryKey: gameKeys.bigGame() });
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      };

      if (immediate) {
        execute();
      } else {
        debounceTimerRef.current = setTimeout(execute, 300);
      }
    };

    const handleStructural = (data: unknown) => {
      if (touchesBigGame(data, trackedRef.current)) {
        invalidate(false);
      }
    };

    // Sent after every ball: timing only (already patched in place by GamesRealtimeSync).
    // Refetching both snapshots here cost two HTTP round trips per ball.
    const handleOperationUpdated = (data: unknown) => {
      const event = parseOperationUpdated(data);
      if (event && CHEAP_OPERATION_REASONS.has(event.reason ?? "")) return;
      handleStructural(data);
    };

    const handleCancelled = (data: unknown) => {
      if (touchesBigGame(data, trackedRef.current)) {
        invalidate(true);
      }
    };

    const events = [
      SOCKET_EVENTS.GAME_STATUS_CHANGED,
      SOCKET_EVENTS.GAME_FINISHED,
      SOCKET_EVENTS.SESSION_UPDATED,
      SOCKET_EVENTS.SESSION_CARTELAS_UPDATED,
      SOCKET_EVENTS.SESSION_PRIZE_UPDATED,
      SOCKET_EVENTS.SLOT_CREATED,
      SOCKET_EVENTS.SLOT_UPDATED,
      SOCKET_EVENTS.SLOT_STATUS_CHANGED,
      SOCKET_EVENTS.SLOT_ENTRY_FEE_UPDATED,
      SOCKET_EVENTS.CHAIN_ROUND_STARTED,
      SOCKET_EVENTS.CHAIN_ROUND_FINISHED,
      SOCKET_EVENTS.MY_CARTELA_REGISTERED,
    ];

    const unsubs = events.map((event) => socketService.on(event, handleStructural));
    unsubs.push(socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, handleOperationUpdated));
    unsubs.push(socketService.on(SOCKET_EVENTS.GAME_CANCELLED, handleCancelled));
    // Reconnect resync (incl. big game + operations) is handled once by `ReconnectResync`.

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      unsubs.forEach((unsub) => unsub());
    };
  }, [queryClient]);
}

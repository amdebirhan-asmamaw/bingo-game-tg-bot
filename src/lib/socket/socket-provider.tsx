"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { socketService } from "./socket-service";

const subscribeStatus = (onChange: () => void) => socketService.onStatusChange(() => onChange());
const getStatus = () => socketService.isConnected();
const getServerStatus = () => false;

const subscribeRoomMembership = (onChange: () => void) =>
  socketService.onRoomMembershipChange(() => onChange());
const getRoomMembership = () => socketService.isInSessionRoom();
const getServerRoomMembership = () => false;

/** Connection status without going through context (avoids re-rendering unrelated consumers). */
export function useSocketConnected(): boolean {
  return useSyncExternalStore(subscribeStatus, getStatus, getServerStatus);
}

/** True while the socket is authenticated and actively joined to a `session:<id>` room (left `games:public`). */
export function useInSessionRoom(): boolean {
  return useSyncExternalStore(subscribeRoomMembership, getRoomMembership, getServerRoomMembership);
}

/**
 * Owns the socket lifecycle (connect, resume, auth handshake). Status is read with
 * `useSocketConnected()` / `useInSessionRoom()` (external store), not through context,
 * so a connect/disconnect re-renders only the components that show it.
 */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const prevAuthKeyRef = useRef<string | null>(null);

  useEffect(() => {
    socketService.connect();
    // Telegram suspends the webview in the background; reconnect promptly on return.
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") socketService.ensureAlive();
    };
    const handleOnline = () => socketService.ensureAlive();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Re-authenticate the socket handshake when the login state changes.
  useEffect(() => {
    if (status === "loading") return;
    const authenticated =
      status === "authenticated" &&
      Boolean(session?.authenticated) &&
      !session?.error;
    socketService.setAuthContext(authenticated);
    const authKey =
      authenticated && session?.user?.id ? `auth:${session.user.id}` : "guest";
    if (prevAuthKeyRef.current !== null && prevAuthKeyRef.current !== authKey) {
      socketService.reconnectWithCurrentAuth();
    }
    prevAuthKeyRef.current = authKey;
  }, [status, session?.authenticated, session?.error, session?.user?.id]);

  return <>{children}</>;
}

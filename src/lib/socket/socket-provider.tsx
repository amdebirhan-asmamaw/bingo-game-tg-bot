"use client";

import React, { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { socketService } from "./socket-service";

interface SocketContextType {
  isConnected: boolean;
  joinSession: (sessionId: string) => void;
  leaveSession: (sessionId: string) => void;
  on: (event: string, callback: (data: unknown) => void) => () => void;
}

// Stable functions: consumers can safely list them as effect dependencies.
const joinSession = (sessionId: string) => socketService.joinSession(sessionId);
const leaveSession = (sessionId: string) => socketService.leaveSession(sessionId);
const on = (event: string, callback: (data: unknown) => void) => socketService.on(event, callback);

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

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  joinSession,
  leaveSession,
  on,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const isConnected = useSocketConnected();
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

  const value = React.useMemo(
    () => ({ isConnected, joinSession, leaveSession, on }),
    [isConnected],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}

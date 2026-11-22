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

/** Connection status without going through context (avoids re-rendering unrelated consumers). */
export function useSocketConnected(): boolean {
  return useSyncExternalStore(subscribeStatus, getStatus, getServerStatus);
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
      if (document.visibilityState === "visible") socketService.connect();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  // Re-authenticate the socket handshake when the login state changes.
  useEffect(() => {
    if (status === "loading") return;
    const authKey =
      status === "authenticated" && session?.user?.id ? `auth:${session.user.id}` : "guest";
    if (prevAuthKeyRef.current !== null && prevAuthKeyRef.current !== authKey) {
      socketService.reconnectWithCurrentAuth();
    }
    prevAuthKeyRef.current = authKey;
  }, [status, session?.user?.id]);

  const value = React.useMemo(
    () => ({ isConnected, joinSession, leaveSession, on }),
    [isConnected],
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}

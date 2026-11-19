"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { socketService } from "./socket-service";

interface SocketContextType {
  isConnected: boolean;
  joinSession: (sessionId: string) => void;
  leaveSession: (sessionId: string) => void;
  on: (event: string, callback: (data: unknown) => void) => () => void;
}

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  joinSession: () => {},
  leaveSession: () => {},
  on: () => () => {},
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const { data: session, status } = useSession();
  const prevAuthKeyRef = useRef<string | null>(null);

  useEffect(() => {
    socketService.connect();

    const unsubConnect = socketService.on("connect", () => {
      setIsConnected(true);
    });
    const unsubDisconnect = socketService.on("disconnect", () => {
      setIsConnected(false);
    });

    // Reconnect on visibility change if user returns to Telegram
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (!socketService.isConnected()) {
          socketService.connect();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      unsubConnect();
      unsubDisconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Re-authenticate socket handshake when NextAuth login/logout state changes
  useEffect(() => {
    if (status === "loading") return;
    const authKey =
      status === "authenticated" && session?.user?.id
        ? `auth:${session.user.id}`
        : "guest";

    if (prevAuthKeyRef.current !== null && prevAuthKeyRef.current !== authKey) {
      socketService.reconnectWithCurrentAuth();
    }
    prevAuthKeyRef.current = authKey;
  }, [status, session?.user?.id]);

  return (
    <SocketContext.Provider
      value={{
        isConnected,
        joinSession: (sessionId) => socketService.joinSession(sessionId),
        leaveSession: (sessionId) => socketService.leaveSession(sessionId),
        on: (event, callback) => socketService.on(event, callback),
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}

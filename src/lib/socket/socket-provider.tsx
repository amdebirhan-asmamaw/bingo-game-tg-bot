"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { socketService } from "./socket-service";
import { tokenStorage } from "@/lib/auth/token-storage";

interface SocketContextType {
  isConnected: boolean;
  joinSession: (sessionId: string) => void;
  leaveSession: (sessionId: string) => void;
  on: (event: string, callback: (data: any) => void) => () => void;
}

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  joinSession: () => {},
  leaveSession: () => {},
  on: () => () => {},
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);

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

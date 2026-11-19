import { io, Socket } from "socket.io-client";
import { appConfig } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";

export type SocketEventListener = (data: unknown) => void;

async function fetchScopedSocketToken(): Promise<string> {
  try {
    const { data } = await apiClient.get<{ token?: string }>("/api/auth/socket-token", {
      baseUrl: "",
      cache: "no-store",
    });
    return data?.token || "";
  } catch {
    return "";
  }
}

class SocketService {
  private socket: Socket | null = null;
  private listeners = new Map<string, Set<SocketEventListener>>();
  private joinedSessionId: string | null = null;
  private isConnecting = false;

  public connect(): void {
    if (typeof window === "undefined") return;
    if (this.socket?.connected || this.isConnecting) return;

    this.isConnecting = true;

    // Dynamically obtain a fresh server-minted access token via the HTTP-only session
    this.socket = io(`${appConfig.socketUrl}/realtime`, {
      path: "/socket.io",
      auth: (cb) => {
        void fetchScopedSocketToken().then((token) => {
          cb({ token });
        });
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.socket.on("connect", () => {
      this.isConnecting = false;
      if (this.joinedSessionId) {
        this.joinSession(this.joinedSessionId);
      }
    });

    this.socket.on("connect_error", (error) => {
      this.isConnecting = false;
      console.warn("[Socket] Connection error:", error.message);
    });

    this.socket.on("disconnect", (reason) => {
      this.isConnecting = false;
      console.log("[Socket] Disconnected:", reason);
    });

    // Reattach all registered listeners to the new socket instance
    this.listeners.forEach((callbacks, event) => {
      this.socket?.on(event, (data) => {
        callbacks.forEach((cb) => cb(data));
      });
    });
  }

  public reconnectWithCurrentAuth(): void {
    if (typeof window === "undefined") return;
    const prevSessionId = this.joinedSessionId;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
    }
    this.joinedSessionId = prevSessionId;
    this.connect();
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.joinedSessionId = null;
      this.isConnecting = false;
    }
  }

  public joinSession(sessionId: string): void {
    this.joinedSessionId = sessionId;
    if (this.socket?.connected) {
      this.socket.emit("game:join", { sessionId });
    }
  }

  public leaveSession(sessionId: string): void {
    if (this.joinedSessionId === sessionId) {
      this.joinedSessionId = null;
    }
    if (this.socket?.connected) {
      this.socket.emit("game:leave", { sessionId });
    }
  }

  public on(event: string, callback: SocketEventListener): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
      this.socket?.on(event, (data) => {
        const set = this.listeners.get(event);
        set?.forEach((cb) => cb(data));
      });
    }

    this.listeners.get(event)!.add(callback);

    // Return unsubscriber function
    return () => {
      const set = this.listeners.get(event);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.listeners.delete(event);
          this.socket?.off(event);
        }
      }
    };
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  public getConnected(): boolean {
    return this.isConnected();
  }
}

export const socketService = new SocketService();

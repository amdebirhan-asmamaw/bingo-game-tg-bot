import { io, Socket } from "socket.io-client";
import { appConfig } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";

export type SocketEventListener = (data: unknown) => void;
type StatusListener = (connected: boolean) => void;
type ReconnectListener = () => void;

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

/**
 * Single socket.io connection for the whole Mini App.
 *
 * - Exactly one `Socket` instance exists at a time (no duplicate connections
 *   when the webview regains focus during an automatic reconnect).
 * - App events are fanned out through one `onAny` dispatcher, so subscribing /
 *   unsubscribing never touches socket.io's own handlers.
 * - Connection lifecycle is exposed via `onStatusChange` / `onReconnect`.
 */
class SocketService {
  private socket: Socket | null = null;
  private listeners = new Map<string, Set<SocketEventListener>>();
  private statusListeners = new Set<StatusListener>();
  private reconnectListeners = new Set<ReconnectListener>();
  private joinedSessionId: string | null = null;
  private hasConnectedOnce = false;

  public connect(): void {
    if (typeof window === "undefined") return;
    if (this.socket) {
      // `active` is true while socket.io is connected or retrying on its own.
      if (!this.socket.connected && !this.socket.active) this.socket.connect();
      return;
    }

    const socket = io(`${appConfig.socketUrl}/realtime`, {
      path: "/socket.io",
      // Fresh server-minted access token from the HTTP-only session on every (re)connect.
      auth: (cb) => {
        void fetchScopedSocketToken().then((token) => cb({ token }));
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on("connect", () => {
      if (this.joinedSessionId) socket.emit("game:join", { sessionId: this.joinedSessionId });
      this.emitStatus(true);
      if (this.hasConnectedOnce) this.reconnectListeners.forEach((cb) => cb());
      this.hasConnectedOnce = true;
    });
    socket.on("disconnect", () => this.emitStatus(false));
    socket.onAny((event: string, data: unknown) => {
      const set = this.listeners.get(event);
      if (!set) return;
      // Copy so listeners may unsubscribe while being notified.
      [...set].forEach((cb) => cb(data));
    });

    this.socket = socket;
  }

  /** Re-handshake with the current session (login / logout). */
  public reconnectWithCurrentAuth(): void {
    if (typeof window === "undefined") return;
    if (!this.socket) {
      this.connect();
      return;
    }
    // Reuses the same instance; the `auth` callback fetches the new token.
    this.socket.disconnect();
    this.socket.connect();
  }

  public disconnect(): void {
    if (!this.socket) return;
    this.socket.removeAllListeners();
    this.socket.offAny();
    this.socket.disconnect();
    this.socket = null;
    this.joinedSessionId = null;
    this.hasConnectedOnce = false;
    this.emitStatus(false);
  }

  public joinSession(sessionId: string): void {
    if (this.joinedSessionId === sessionId && this.socket?.connected) return;
    this.joinedSessionId = sessionId;
    if (this.socket?.connected) this.socket.emit("game:join", { sessionId });
  }

  public leaveSession(sessionId: string): void {
    if (this.joinedSessionId === sessionId) this.joinedSessionId = null;
    if (this.socket?.connected) this.socket.emit("game:leave", { sessionId });
  }

  /** Subscribe to an app event. Returns an unsubscriber that removes only this callback. */
  public on(event: string, callback: SocketEventListener): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(callback);
    return () => {
      const current = this.listeners.get(event);
      if (!current) return;
      current.delete(callback);
      if (current.size === 0) this.listeners.delete(event);
    };
  }

  /** Called with the current status immediately, then on every change. */
  public onStatusChange(callback: StatusListener): () => void {
    this.statusListeners.add(callback);
    callback(this.isConnected());
    return () => this.statusListeners.delete(callback);
  }

  /** Called after the socket reconnects (not on the first connect) — resync state here. */
  public onReconnect(callback: ReconnectListener): () => void {
    this.reconnectListeners.add(callback);
    return () => this.reconnectListeners.delete(callback);
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  private emitStatus(connected: boolean) {
    this.statusListeners.forEach((cb) => cb(connected));
  }
}

export const socketService = new SocketService();

import { io, Socket } from "socket.io-client";
import { appConfig } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";
import { getDeviceId } from "@/lib/auth/device-id";

export type SocketEventListener = (data: unknown) => void;
type StatusListener = (connected: boolean) => void;
type ReconnectListener = () => void;

async function fetchScopedSocketToken(): Promise<string> {
  try {
    const { data } = await apiClient.get<{ token?: string }>("/api/auth/socket-token", {
      baseUrl: "",
      cache: "no-store",
      skipSessionExpiredHandler: true,
    });
    return data?.token || "";
  } catch {
    return "";
  }
}

/**
 * Single socket.io connection for the whole Mini App.
 *
 * - Passes `{ token, deviceId }` on every (re)connect handshake.
 * - Skips `game:join` / `game:leave` on unauthenticated guest sockets
 *   (backend rejects unauthenticated `game:join` with `WsException('Unauthorized')`;
 *   guests receive public broadcasts via the server's `games:public` room).
 * - Uses ACK with 3s timeout on authenticated `game:join`.
 */
class SocketService {
  private socket: Socket | null = null;
  private listeners = new Map<string, Set<SocketEventListener>>();
  private statusListeners = new Set<StatusListener>();
  private reconnectListeners = new Set<ReconnectListener>();
  private joinedSessionId: string | null = null;
  private hasConnectedOnce = false;
  private isAuthenticatedSocket = false;

  public connect(): void {
    if (typeof window === "undefined") return;
    if (this.socket) {
      if (!this.socket.connected && !this.socket.active) this.socket.connect();
      return;
    }

    const socket = io(`${appConfig.socketUrl}/realtime`, {
      path: "/socket.io",
      auth: (cb) => {
        const deviceId = getDeviceId();
        void fetchScopedSocketToken().then((token) => {
          this.isAuthenticatedSocket = Boolean(token);
          cb({ token, deviceId });
        });
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on("connect", () => {
      if (this.joinedSessionId && this.isAuthenticatedSocket) {
        this.emitJoinWithAck(socket, this.joinedSessionId);
      }
      this.emitStatus(true);
      if (this.hasConnectedOnce) this.reconnectListeners.forEach((cb) => cb());
      this.hasConnectedOnce = true;
    });
    socket.on("disconnect", () => this.emitStatus(false));
    socket.onAny((event: string, data: unknown) => {
      const set = this.listeners.get(event);
      if (!set) return;
      [...set].forEach((cb) => cb(data));
    });

    this.socket = socket;
  }

  private emitJoinWithAck(socket: Socket, sessionId: string): void {
    try {
      socket.timeout(3000).emit("game:join", { sessionId }, () => {
        // Best-effort ACK; snapshot reconciliation handles state convergence.
      });
    } catch {
      // Ignore transient disconnect
    }
  }

  /** Re-handshake with the current session (login / logout). */
  public reconnectWithCurrentAuth(): void {
    if (typeof window === "undefined") return;
    if (!this.socket) {
      this.connect();
      return;
    }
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
    this.isAuthenticatedSocket = false;
    this.emitStatus(false);
  }

  public joinSession(sessionId: string): void {
    if (this.joinedSessionId === sessionId && this.socket?.connected) return;
    this.joinedSessionId = sessionId;
    if (this.socket?.connected && this.isAuthenticatedSocket) {
      this.emitJoinWithAck(this.socket, sessionId);
    }
  }

  public leaveSession(sessionId: string): void {
    if (this.joinedSessionId === sessionId) this.joinedSessionId = null;
    if (this.socket?.connected && this.isAuthenticatedSocket) {
      this.socket.emit("game:leave", { sessionId });
    }
  }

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

  public onStatusChange(callback: StatusListener): () => void {
    this.statusListeners.add(callback);
    callback(this.isConnected());
    return () => this.statusListeners.delete(callback);
  }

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

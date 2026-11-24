import { io, Socket } from "socket.io-client";
import { appConfig } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";

export type SocketEventListener = (data: unknown) => void;
type StatusListener = (connected: boolean) => void;
type ReconnectListener = () => void;

const DEVICE_ID_STORAGE_KEY = "fb_tma_device_id";
const JOIN_ACK_TIMEOUT_MS = 3_000;
const JOIN_RETRY_DELAY_MS = 1_500;
const MAX_JOIN_RETRIES = 4;

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tma-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "";
  }
}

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
 * - Authenticated players confirm `game:join` with ACK + bounded retry, while
 *   guests remain in `games:public` without emitting `game:join`.
 * - App events are fanned out through one `onAny` dispatcher.
 */
class SocketService {
  private socket: Socket | null = null;
  private listeners = new Map<string, Set<SocketEventListener>>();
  private statusListeners = new Set<StatusListener>();
  private roomListeners = new Set<(inSession: boolean) => void>();
  private reconnectListeners = new Set<ReconnectListener>();
  private desiredSessionId: string | null = null;
  private joinedSessionId: string | null = null;
  private authenticated = false;
  private deviceIdOverride: string | null = null;
  private joinRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private joinAttemptSeq = 0;
  private hasConnectedOnce = false;

  public setAuthContext(authenticated: boolean, deviceId?: string | null): void {
    const wasAuthenticated = this.authenticated;
    this.authenticated = authenticated;
    if (deviceId) this.deviceIdOverride = deviceId;

    if (!authenticated) {
      this.clearJoinRetry();
      this.setJoinedSessionId(null);
      return;
    }

    // If login completed while a desired session is waiting and the socket is up, join now.
    if (!wasAuthenticated && this.desiredSessionId && this.socket?.connected) {
      void this.performJoin(this.desiredSessionId, 0);
    }
  }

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
        const deviceId = this.deviceIdOverride || getOrCreateDeviceId();
        void fetchScopedSocketToken().then((token) =>
          cb({
            ...(token ? { token } : {}),
            ...(deviceId ? { deviceId } : {}),
          }),
        );
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on("connect", () => {
      this.setJoinedSessionId(null);
      if (this.desiredSessionId && this.authenticated) {
        void this.performJoin(this.desiredSessionId, 0);
      }
      this.emitStatus(true);
      if (this.hasConnectedOnce) this.reconnectListeners.forEach((cb) => cb());
      this.hasConnectedOnce = true;
    });
    socket.on("disconnect", () => {
      this.clearJoinRetry();
      this.setJoinedSessionId(null);
      this.emitStatus(false);
    });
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
    this.clearJoinRetry();
    this.setJoinedSessionId(null);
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
    this.clearJoinRetry();
    this.socket.removeAllListeners();
    this.socket.offAny();
    this.socket.disconnect();
    this.socket = null;
    this.desiredSessionId = null;
    this.setJoinedSessionId(null);
    this.hasConnectedOnce = false;
    this.emitStatus(false);
  }

  public joinSession(sessionId: string): void {
    if (!sessionId) return;
    if (this.desiredSessionId === sessionId && this.joinedSessionId === sessionId && this.socket?.connected) {
      return;
    }
    this.desiredSessionId = sessionId;
    if (!this.authenticated || !this.socket?.connected) return;
    void this.performJoin(sessionId, 0);
  }

  public leaveSession(sessionId: string): void {
    if (this.desiredSessionId === sessionId) {
      this.desiredSessionId = null;
      this.clearJoinRetry();
    }
    const wasJoined = this.joinedSessionId === sessionId;
    if (wasJoined) this.setJoinedSessionId(null);
    if (!this.socket?.connected || !this.authenticated) return;
    this.socket.emit("game:leave", { sessionId });
  }

  public isInSessionRoom(): boolean {
    return Boolean(this.socket?.connected && this.authenticated && this.joinedSessionId);
  }

  public onRoomMembershipChange(callback: (inSession: boolean) => void): () => void {
    this.roomListeners.add(callback);
    callback(this.isInSessionRoom());
    return () => this.roomListeners.delete(callback);
  }

  private async performJoin(sessionId: string, attempt: number): Promise<void> {
    if (!this.socket?.connected || !this.authenticated || this.desiredSessionId !== sessionId) return;
    this.clearJoinRetry();
    const seq = ++this.joinAttemptSeq;

    try {
      const ack = (await this.socket.timeout(JOIN_ACK_TIMEOUT_MS).emitWithAck("game:join", {
        sessionId,
      })) as { ok?: boolean; joined?: boolean } | null | undefined;

      if (seq !== this.joinAttemptSeq || this.desiredSessionId !== sessionId || !this.socket?.connected) {
        return;
      }

      if (ack && (ack.ok === false || ack.joined === false)) {
        this.scheduleJoinRetry(sessionId, attempt);
        return;
      }

      this.setJoinedSessionId(sessionId);
    } catch {
      if (seq !== this.joinAttemptSeq || this.desiredSessionId !== sessionId || !this.socket?.connected) {
        return;
      }
      this.scheduleJoinRetry(sessionId, attempt);
    }
  }

  private scheduleJoinRetry(sessionId: string, attempt: number): void {
    if (attempt >= MAX_JOIN_RETRIES || this.desiredSessionId !== sessionId) return;
    this.clearJoinRetry();
    this.joinRetryTimer = setTimeout(() => {
      this.joinRetryTimer = null;
      void this.performJoin(sessionId, attempt + 1);
    }, JOIN_RETRY_DELAY_MS * (attempt + 1));
  }

  private clearJoinRetry(): void {
    if (this.joinRetryTimer) {
      clearTimeout(this.joinRetryTimer);
      this.joinRetryTimer = null;
    }
  }

  private setJoinedSessionId(sessionId: string | null): void {
    const prevInRoom = this.joinedSessionId !== null;
    this.joinedSessionId = sessionId;
    const nextInRoom = this.isInSessionRoom();
    if (prevInRoom !== nextInRoom) {
      this.roomListeners.forEach((cb) => cb(nextInRoom));
    }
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

import { io, Socket } from "socket.io-client";
import { resolveSocketUrl } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";
import { SocketTokenCache } from "./socket-token-cache";

export type SocketEventListener = (data: unknown) => void;
type StatusListener = (connected: boolean) => void;
type ReconnectListener = () => void;

const DEVICE_ID_STORAGE_KEY = "fb_tma_device_id";
const JOIN_ACK_TIMEOUT_MS = 3_000;
const JOIN_RETRY_DELAY_MS = 1_500;
const MAX_JOIN_RETRIES = 4;
/** Handshakes must not wait long on the cross-host BFF token route. */
const TOKEN_FETCH_TIMEOUT_MS = 3_000;
/** Rejected authenticated handshakes before falling back to a guest connection. */
const MAX_AUTH_FAILURES = 2;
/** While on the guest fallback, retry an authenticated handshake this often. */
const AUTH_RETRY_AFTER_GUEST_MS = 30_000;
const LIVENESS_ACK_TIMEOUT_MS = 2_000;
const LIVENESS_MIN_INTERVAL_MS = 3_000;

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
      timeoutMs: TOKEN_FETCH_TIMEOUT_MS,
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
  private tokenCache = new SocketTokenCache(fetchScopedSocketToken);
  private authFailures = 0;
  private guestFallback = false;
  private guestFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private connectedWithToken = false;
  private pingSupported = false;
  private lastLivenessCheckAt = 0;

  public setAuthContext(authenticated: boolean, deviceId?: string | null): void {
    const wasAuthenticated = this.authenticated;
    this.authenticated = authenticated;
    if (deviceId) this.deviceIdOverride = deviceId;

    if (authenticated) {
      // Warm the token so the next handshake doesn't wait on the BFF.
      void this.tokenCache.get();
    } else {
      this.tokenCache.clear();
    }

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

    const socketUrl = resolveSocketUrl(
      process.env.NEXT_PUBLIC_SOCKET_URL,
      process.env.NEXT_PUBLIC_API_URL,
      window.location.protocol,
    );
    if (/\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(socketUrl) && !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
      // A phone can never reach the developer's localhost: realtime would silently
      // degrade to the 2s polling fallback and balls would arrive late.
      console.error(
        "[socket] NEXT_PUBLIC_SOCKET_URL points to localhost but the app is served from another host; set it to the public backend URL.",
      );
    }
    const socket = io(`${socketUrl}/realtime`, {
      path: "/socket.io",
      // Fresh server-minted access token from the HTTP-only session on every (re)connect.
      auth: (cb) => {
        const deviceId = this.deviceIdOverride || getOrCreateDeviceId();
        const send = (token: string) => {
          this.connectedWithToken = Boolean(token);
          cb({
            ...(token ? { token } : {}),
            ...(deviceId ? { deviceId } : {}),
          });
        };
        if (this.guestFallback) return send("");
        const cached = this.tokenCache.peek();
        if (cached) return send(cached);
        // Never let a slow token route hold the handshake: fall back to guest (public balls still flow).
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          send("");
        }, TOKEN_FETCH_TIMEOUT_MS);
        void this.tokenCache.get().then((token) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          send(token);
        });
      },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });

    socket.on("connect", () => {
      if (this.connectedWithToken) this.authFailures = 0;
      // Connected as guest only because the token was slow: upgrade once it's cached.
      if (!this.connectedWithToken && this.authenticated && !this.guestFallback) {
        void this.tokenCache.get().then((token) => {
          if (token && this.socket?.connected && !this.connectedWithToken) this.forceReconnect();
        });
      }
      this.setJoinedSessionId(null);
      if (this.desiredSessionId && this.authenticated) {
        void this.performJoin(this.desiredSessionId, 0);
      }
      this.emitStatus(true);
      if (this.hasConnectedOnce) this.reconnectListeners.forEach((cb) => cb());
      this.hasConnectedOnce = true;
    });
    socket.on("connect_error", (error: Error) => {
      console.warn("[socket] connect_error:", error.message, "url:", socketUrl);
      if (!/unauthori[sz]ed/i.test(error.message) || !this.connectedWithToken) return;
      // Token rejected (expired/revoked): drop it so the next attempt fetches a fresh one.
      this.tokenCache.clear();
      this.authFailures += 1;
      if (this.authFailures >= MAX_AUTH_FAILURES) this.enterGuestFallback();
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
    this.tokenCache.clear();
    this.guestFallback = false;
    this.authFailures = 0;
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

  /** Drop the current transport and handshake again right away (zombie socket / auth upgrade). */
  public forceReconnect(): void {
    if (!this.socket) {
      this.connect();
      return;
    }
    this.socket.disconnect();
    this.socket.connect();
  }

  /**
   * Call when the webview becomes visible / goes online again: reconnect at once instead
   * of waiting for socket.io's backoff, and probe a "connected" socket that may be dead.
   */
  public ensureAlive(): void {
    if (typeof window === "undefined") return;
    const socket = this.socket;
    if (!socket) {
      this.connect();
      return;
    }
    if (!socket.connected) {
      this.forceReconnect();
      return;
    }
    const now = Date.now();
    if (now - this.lastLivenessCheckAt < LIVENESS_MIN_INTERVAL_MS) return;
    this.lastLivenessCheckAt = now;
    socket
      .timeout(LIVENESS_ACK_TIMEOUT_MS)
      .emitWithAck("realtime:ping", {})
      .then(() => {
        this.pingSupported = true;
      })
      .catch(() => {
        // Only trust a missing ack once the backend has proven it answers pings.
        if (this.pingSupported && this.socket === socket && socket.connected) this.forceReconnect();
      });
  }

  private enterGuestFallback(): void {
    if (this.guestFallback) return;
    this.guestFallback = true;
    if (this.guestFallbackTimer) clearTimeout(this.guestFallbackTimer);
    this.guestFallbackTimer = setTimeout(() => {
      this.guestFallbackTimer = null;
      this.guestFallback = false;
      this.authFailures = 0;
      if (this.authenticated && this.socket?.connected && !this.connectedWithToken) this.forceReconnect();
    }, AUTH_RETRY_AFTER_GUEST_MS);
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

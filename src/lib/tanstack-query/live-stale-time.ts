/**
 * staleTime for data the socket keeps fresh (operations, sessions, cartelas,
 * wallet). While connected, events patch or invalidate it, so a new observer
 * (navigating between screens) must not refetch it again. When the socket is
 * down, fall back to the short polling-era value. The safety-net
 * refetchInterval still runs either way, and ReconnectResync refetches
 * everything after a reconnect.
 */
export function liveStaleTime(isSocketConnected: boolean, disconnectedMs: number): number {
  return isSocketConnected ? Infinity : disconnectedMs;
}

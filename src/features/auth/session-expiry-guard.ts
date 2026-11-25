export const SESSION_EXPIRY_COOLDOWN_MS = 5_000;

/**
 * Prevents concurrent or back-to-back 401 responses from firing duplicate
 * signOut/toast/modal storms, and ignores 401s when the client is already a guest.
 */
export class SessionExpiryCoordinator {
  private handling = false;
  private lastTriggeredAt = -Infinity;

  constructor(private readonly cooldownMs: number = SESSION_EXPIRY_COOLDOWN_MS) {}

  public tryBegin(hasActiveSession: boolean, nowMs: number = Date.now()): boolean {
    if (!hasActiveSession || this.handling) {
      return false;
    }
    if (nowMs - this.lastTriggeredAt < this.cooldownMs) {
      return false;
    }
    this.handling = true;
    this.lastTriggeredAt = nowMs;
    return true;
  }

  public finish(): void {
    this.handling = false;
  }

  /** Call on fresh interactive login so a later expiry can notify again. */
  public reset(): void {
    this.handling = false;
    this.lastTriggeredAt = -Infinity;
  }
}

/**
 * Sign-in outcomes that are not plain failures. NextAuth only forwards
 * `error.message` from `authorize()` to the client, so they travel encoded as
 * `CODE|arg1|arg2`. Shared by the server providers and the client views.
 */
export const AUTH_ERROR = {
  /** Telegram account not linked yet: args = [ticket, expiresAt]. */
  NEEDS_PHONE: "NEEDS_PHONE",
  /** Telegram phone verified, now user must choose a password: args = [ticket, expiresAt]. */
  NEEDS_PASSWORD: "NEEDS_PASSWORD",
  /** Contact shared in the bot chat hasn't reached the server yet. */
  CONTACT_PENDING: "CONTACT_PENDING",
  /** The Telegram number isn't an Ethio Telecom mobile: args = [message]. */
  PHONE_NOT_SUPPORTED: "PHONE_NOT_SUPPORTED",
  /** Account blocked by an admin: args = [message]. */
  USER_BLOCKED: "USER_BLOCKED",
  /** Sign-in ticket missing / expired / already used. */
  TICKET_EXPIRED: "TICKET_EXPIRED",
  /** Backend unreachable or too slow. */
  UNAVAILABLE: "AUTH_UNAVAILABLE",
  /** Expected Telegram endpoint isn't deployed on the backend yet (e.g. 404). */
  ROUTE_UNAVAILABLE: "AUTH_ROUTE_UNAVAILABLE",
} as const;

export type AuthErrorCode = (typeof AUTH_ERROR)[keyof typeof AUTH_ERROR];

const SEPARATOR = "|";
const KNOWN = new Set<string>(Object.values(AUTH_ERROR));

export function encodeAuthError(code: AuthErrorCode, ...args: string[]): string {
  return [code, ...args.map((a) => a.replaceAll(SEPARATOR, " "))].join(SEPARATOR);
}

export interface DecodedAuthError {
  code: AuthErrorCode | null;
  args: string[];
  /** Human-readable message for unknown errors. */
  message: string;
}

export function decodeAuthError(raw: string | null | undefined): DecodedAuthError {
  const value = raw ?? "";
  const [head, ...rest] = value.split(SEPARATOR);
  if (KNOWN.has(head)) return { code: head as AuthErrorCode, args: rest, message: rest[0] ?? "" };
  return { code: null, args: [], message: value };
}

/** Backend texts that mean the sign-in ticket can no longer be used. */
export function isTicketExpiredMessage(message: string): boolean {
  return /ticket|expired|already used|telegram session/i.test(message);
}

/** A sign-in outcome the UI handles specially (blocked, unsupported number, …). */
export class AuthFlowError extends Error {
  readonly code: AuthErrorCode | null;
  readonly args: string[];

  constructor(decoded: DecodedAuthError, fallback: string) {
    super(decoded.message || fallback);
    this.name = "AuthFlowError";
    this.code = decoded.code;
    this.args = decoded.args;
  }
}

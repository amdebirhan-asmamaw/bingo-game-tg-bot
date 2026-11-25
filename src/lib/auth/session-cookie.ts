const PUBLIC_URL =
  process.env.NEXTAUTH_URL ||
  process.env.NEXT_PUBLIC_TMA_URL ||
  "http://localhost:3000";

export const IS_HTTPS_SESSION = PUBLIC_URL.startsWith("https://");

export const SECURE_SESSION_COOKIE_NAME = "__Secure-fb.session-token";
export const PLAIN_SESSION_COOKIE_NAME = "fb.session-token";
export const SESSION_COOKIE_NAME = IS_HTTPS_SESSION
  ? SECURE_SESSION_COOKIE_NAME
  : PLAIN_SESSION_COOKIE_NAME;

export interface SessionCookieRequestLike {
  headers: Pick<Headers, "get">;
  nextUrl?: { protocol?: string };
}

export function isHttpsSessionRequest(
  req?: SessionCookieRequestLike | null,
): boolean {
  if (IS_HTTPS_SESSION) return true;
  if (!req) return false;

  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "https") return true;

  try {
    if (req.nextUrl?.protocol === "https:") return true;
    const host = req.headers.get("host")?.toLowerCase() ?? "";
    if (host.endsWith(".trycloudflare.com") || host.includes("ngrok")) {
      return true;
    }
  } catch {
    // Ignore URL parsing issues
  }

  return false;
}

export function resolveSessionCookieName(isHttps: boolean): string {
  return isHttps ? SECURE_SESSION_COOKIE_NAME : PLAIN_SESSION_COOKIE_NAME;
}

export function resolveSessionCookieOptions(isHttps: boolean) {
  return {
    httpOnly: true as const,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    path: "/",
    secure: isHttps,
  };
}

export function getExpiredSessionCookieHeaders(
  isHttps: boolean,
): Array<{ name: string; value: string; options: ReturnType<typeof resolveSessionCookieOptions> & { maxAge: number } }> {
  const base = resolveSessionCookieOptions(isHttps);
  return [SECURE_SESSION_COOKIE_NAME, PLAIN_SESSION_COOKIE_NAME].map((name) => {
    const isSecureName = name === SECURE_SESSION_COOKIE_NAME;
    return {
      name,
      value: "",
      options: {
        ...base,
        secure: isSecureName ? true : base.secure,
        sameSite: isSecureName ? "none" : base.sameSite,
        maxAge: 0,
      },
    };
  });
}

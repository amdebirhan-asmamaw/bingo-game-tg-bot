import { NextRequest, NextResponse } from "next/server";
import { encode, getToken, type JWT } from "next-auth/jwt";
import type { User } from "@/features/auth/auth.types";
import {
  fetchWithTimeout,
  getBackendApiUrl,
  isTelegramInitDataFresh,
  parseJwtExpiryMs,
  refreshBackendSession,
  unwrapBackendData,
} from "./backend-fetch";
import { getNextAuthSecret } from "./next-auth";
import {
  getExpiredSessionCookieHeaders,
  isHttpsSessionRequest,
  PLAIN_SESSION_COOKIE_NAME,
  resolveSessionCookieName,
  resolveSessionCookieOptions,
  SECURE_SESSION_COOKIE_NAME,
} from "./session-cookie";

const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export interface ResolvedSessionResult {
  accessToken: string | null;
  jwt: JWT | null;
  updatedJwt: JWT | null;
  clearCookie: boolean;
  isHttps: boolean;
}

export async function getServerSessionJwt(
  req: NextRequest,
): Promise<JWT | null> {
  const isHttps = isHttpsSessionRequest(req);
  const primaryName = resolveSessionCookieName(isHttps);
  const fallbackName = isHttps ? PLAIN_SESSION_COOKIE_NAME : SECURE_SESSION_COOKIE_NAME;
  const secret = getNextAuthSecret();

  return (
    (await getToken({ req, secret, cookieName: primaryName })) ??
    (await getToken({ req, secret, cookieName: fallbackName }))
  );
}

/** Telegram user id inside initData (unverified here; the backend verifies the signature). */
function initDataTelegramId(initData: string): string | null {
  try {
    const raw = new URLSearchParams(initData).get("user");
    const id = raw ? (JSON.parse(raw) as { id?: number | string }).id : null;
    return id != null ? String(id) : null;
  } catch {
    return null;
  }
}

async function tryBoundedTelegramReauth(
  initData: string,
  expectedTelegramId: string,
  deviceId?: string,
): Promise<{ accessToken: string; refreshToken: string; user: User } | null> {
  if (!initData || !isTelegramInitDataFresh(initData, 86400)) {
    return null;
  }

  try {
    const response = await fetchWithTimeout(
      `${getBackendApiUrl()}/auth/telegram/start`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData,
          ...(deviceId ? { deviceId } : {}),
        }),
        cache: "no-store",
      },
      10_000,
    );

    if (!response.ok) return null;
    const raw = await response.json().catch(() => null);
    const data = unwrapBackendData<{
      status: string;
      accessToken?: string;
      refreshToken?: string;
      user?: User;
    }>(raw);

    if (
      data?.status === "authenticated" &&
      data.accessToken &&
      data.refreshToken &&
      data.user &&
      String(data.user.telegramId ?? "") === expectedTelegramId
    ) {
      return {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function resolveServerAccessToken(
  req: NextRequest,
  options?: { forceRefresh?: boolean; allowTelegramFallback?: boolean },
): Promise<ResolvedSessionResult> {
  const isHttps = isHttpsSessionRequest(req);
  const jwt = await getServerSessionJwt(req);

  if (!jwt) {
    return {
      accessToken: null,
      jwt: null,
      updatedJwt: null,
      clearCookie: false,
      isHttps,
    };
  }

  if (jwt.error === "RefreshAccessTokenError") {
    return {
      accessToken: null,
      jwt: null,
      updatedJwt: null,
      clearCookie: true,
      isHttps,
    };
  }

  const isFresh =
    Boolean(jwt.accessToken) &&
    Boolean(jwt.accessTokenExpires) &&
    Date.now() < (jwt.accessTokenExpires as number) - 30_000;

  if (!options?.forceRefresh && isFresh && jwt.accessToken) {
    return {
      accessToken: jwt.accessToken,
      jwt,
      updatedJwt: null,
      clearCookie: false,
      isHttps,
    };
  }

  // Strategy 1: Refresh backend token pair using HTTP-only cookie refreshToken
  if (jwt.refreshToken) {
    const refreshed = await refreshBackendSession(
      jwt.refreshToken,
      jwt.deviceId,
    );
    if (refreshed) {
      const updatedJwt: JWT = {
        ...jwt,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken,
        accessTokenExpires: parseJwtExpiryMs(refreshed.accessToken),
        user: refreshed.user || jwt.user,
        error: undefined,
      };
      return {
        accessToken: refreshed.accessToken,
        jwt: updatedJwt,
        updatedJwt,
        clearCookie: false,
        isHttps,
      };
    }
  }

  // Strategy 2: bounded Telegram re-authentication when the refresh token can't be
  // used — only for the SAME Telegram account the cookie session belongs to. Never
  // switches accounts (e.g. a phone/password session inside someone's Telegram) and
  // never creates a session for an account that wasn't signed in here.
  if (options?.allowTelegramFallback) {
    const freshInitData = req.headers.get("x-telegram-init-data")?.trim();
    const sessionTelegramId = (jwt.user as User | undefined)?.telegramId ?? null;
    if (freshInitData && sessionTelegramId && initDataTelegramId(freshInitData) === String(sessionTelegramId)) {
      const reauthed = await tryBoundedTelegramReauth(
        freshInitData,
        String(sessionTelegramId),
        jwt.deviceId,
      );
      if (reauthed) {
        const updatedJwt: JWT = {
          ...jwt,
          accessToken: reauthed.accessToken,
          refreshToken: reauthed.refreshToken,
          accessTokenExpires: parseJwtExpiryMs(reauthed.accessToken),
          user: reauthed.user,
          error: undefined,
        };
        return {
          accessToken: reauthed.accessToken,
          jwt: updatedJwt,
          updatedJwt,
          clearCookie: false,
          isHttps,
        };
      }
    }
  }

  return { accessToken: null, jwt: null, updatedJwt: null, clearCookie: true, isHttps };
}

export async function applySessionCookieUpdates(
  res: NextResponse,
  updatedJwt: JWT | null,
  clearCookie: boolean,
  isHttps = false,
): Promise<void> {
  const cookieOpts = resolveSessionCookieOptions(isHttps);

  if (clearCookie) {
    for (const expired of getExpiredSessionCookieHeaders(isHttps)) {
      res.cookies.set(expired.name, expired.value, expired.options);
    }
    return;
  }

  if (updatedJwt) {
    const encoded = await encode({
      token: updatedJwt,
      secret: getNextAuthSecret(),
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    const activeCookieName = resolveSessionCookieName(isHttps);
    const staleCookieName = isHttps
      ? PLAIN_SESSION_COOKIE_NAME
      : SECURE_SESSION_COOKIE_NAME;

    res.cookies.set(activeCookieName, encoded, {
      ...cookieOpts,
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    const staleExpired = getExpiredSessionCookieHeaders(isHttps).find(
      (entry) => entry.name === staleCookieName,
    );
    if (staleExpired) {
      res.cookies.set(staleExpired.name, staleExpired.value, staleExpired.options);
    }
  }
}

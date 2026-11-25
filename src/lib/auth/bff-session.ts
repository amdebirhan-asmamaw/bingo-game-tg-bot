import { NextRequest, NextResponse } from "next/server";
import { encode, getToken, type JWT } from "next-auth/jwt";
import type { User } from "@/features/auth/auth.types";
import {
  fetchWithTimeout,
  getBackendApiUrl,
  isTelegramInitDataFresh,
  parseJwtExpiryMs,
  parseTelegramInitDataPayload,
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

async function tryBoundedTelegramReauth(
  initData: string,
  deviceId?: string,
): Promise<{ accessToken: string; refreshToken: string; user: User } | null> {
  if (!initData || !isTelegramInitDataFresh(initData, 86400)) {
    return null;
  }

  const telegramPayload = parseTelegramInitDataPayload(initData);
  try {
    const response = await fetchWithTimeout(
      `${getBackendApiUrl()}/auth/telegram/start`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData,
          ...(telegramPayload ? { telegram: telegramPayload } : {}),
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
      data.user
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

  // Strategy 2: Bounded Telegram initData re-authentication fallback (within backend 24h window)
  if (options?.allowTelegramFallback) {
    const freshInitData = req.headers.get("x-telegram-init-data")?.trim();
    if (freshInitData) {
      const reauthed = await tryBoundedTelegramReauth(
        freshInitData,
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

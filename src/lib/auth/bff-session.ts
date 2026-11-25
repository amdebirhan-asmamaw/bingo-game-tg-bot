import { NextRequest, NextResponse } from "next/server";
import { encode, getToken, type JWT } from "next-auth/jwt";
import type { User } from "@/features/auth/auth.types";
import {
  extractBackendErrorDetails,
  fetchWithTimeout,
  getBackendApiUrl,
  isTelegramInitDataFresh,
  parseJwtExpiryMs,
  parseTelegramInitDataPayload,
  refreshBackendSessionDetailed,
  unwrapBackendData,
} from "./backend-fetch";
import {
  getNextAuthSecret,
  IS_HTTPS_SESSION,
  SESSION_COOKIE_NAME,
} from "./next-auth";

const SESSION_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

export interface ResolvedSessionResult {
  accessToken: string | null;
  jwt: JWT | null;
  updatedJwt: JWT | null;
  clearCookie: boolean;
  blockedReason?: string | null;
}

export async function getServerSessionJwt(
  req: NextRequest,
): Promise<JWT | null> {
  return getToken({
    req,
    secret: getNextAuthSecret(),
    cookieName: SESSION_COOKIE_NAME,
  });
}

async function tryBoundedTelegramReauth(
  initData: string,
  deviceId?: string,
  userAgent?: string,
): Promise<
  | { ok: true; accessToken: string; refreshToken: string; user: User }
  | { ok: false; blocked: true; reason: string | null }
  | { ok: false; blocked: false }
> {
  if (!initData || !isTelegramInitDataFresh(initData, 7200)) {
    return { ok: false, blocked: false };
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
          platform: "telegram",
          ...(userAgent ? { userAgent } : {}),
        }),
        cache: "no-store",
      },
      15_000,
    );

    const raw = await response.json().catch(() => null);
    if (!response.ok) {
      const err = extractBackendErrorDetails(raw);
      if (response.status === 403 && err.code === "USER_BLOCKED") {
        return { ok: false, blocked: true, reason: err.reason || err.message };
      }
      return { ok: false, blocked: false };
    }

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
        ok: true,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      };
    }
    return { ok: false, blocked: false };
  } catch {
    return { ok: false, blocked: false };
  }
}

export async function resolveServerAccessToken(
  req: NextRequest,
  options?: { forceRefresh?: boolean; allowTelegramFallback?: boolean },
): Promise<ResolvedSessionResult> {
  const jwt = await getServerSessionJwt(req);

  if (!jwt) {
    return {
      accessToken: null,
      jwt: null,
      updatedJwt: null,
      clearCookie: false,
    };
  }

  if (jwt.error === "RefreshAccessTokenError") {
    return {
      accessToken: null,
      jwt: null,
      updatedJwt: null,
      clearCookie: true,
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
    };
  }

  const userAgent = req.headers.get("user-agent") || undefined;

  // Strategy 1: Refresh backend token pair using HTTP-only cookie refreshToken
  if (jwt.refreshToken) {
    const refreshed = await refreshBackendSessionDetailed(jwt.refreshToken, jwt.deviceId, {
      platform: req.headers.get("x-telegram-init-data") ? "telegram" : "web",
      userAgent,
    });
    if (refreshed.ok) {
      const updatedJwt: JWT = {
        ...jwt,
        accessToken: refreshed.data.accessToken,
        refreshToken: refreshed.data.refreshToken,
        accessTokenExpires: parseJwtExpiryMs(refreshed.data.accessToken),
        user: refreshed.data.user || jwt.user,
        error: undefined,
      };
      return {
        accessToken: refreshed.data.accessToken,
        jwt: updatedJwt,
        updatedJwt,
        clearCookie: false,
      };
    }
    if (refreshed.blocked) {
      return {
        accessToken: null,
        jwt: null,
        updatedJwt: null,
        clearCookie: true,
        blockedReason: refreshed.reason,
      };
    }
  }

  // Strategy 2: Bounded Telegram initData re-authentication fallback (only if fresh <= 2h)
  if (options?.allowTelegramFallback) {
    const freshInitData = req.headers.get("x-telegram-init-data")?.trim();
    if (freshInitData) {
      const reauthed = await tryBoundedTelegramReauth(
        freshInitData,
        jwt.deviceId,
        userAgent,
      );
      if (reauthed.ok) {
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
        };
      }
      if (reauthed.blocked) {
        return {
          accessToken: null,
          jwt: null,
          updatedJwt: null,
          clearCookie: true,
          blockedReason: reauthed.reason,
        };
      }
    }
  }

  return { accessToken: null, jwt: null, updatedJwt: null, clearCookie: true };
}

export async function applySessionCookieUpdates(
  res: NextResponse,
  updatedJwt: JWT | null,
  clearCookie: boolean,
): Promise<void> {
  if (clearCookie) {
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: IS_HTTPS_SESSION ? "none" : "lax",
      path: "/",
      secure: IS_HTTPS_SESSION,
      maxAge: 0,
    });
    return;
  }

  if (updatedJwt) {
    const encoded = await encode({
      token: updatedJwt,
      secret: getNextAuthSecret(),
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    res.cookies.set(SESSION_COOKIE_NAME, encoded, {
      httpOnly: true,
      sameSite: IS_HTTPS_SESSION ? "none" : "lax",
      path: "/",
      secure: IS_HTTPS_SESSION,
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }
}

import { NextRequest, NextResponse } from "next/server";
import {
  extractBackendErrorMessage,
  fetchWithTimeout,
  getBackendApiUrl,
  unwrapBackendData,
} from "@/lib/auth/backend-fetch";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";
import { resolveSessionRouteTimeoutMs } from "@/lib/auth/bff-timeouts";
import { SESSION_AUTH_PATHS } from "@/lib/http/api-routing";

/**
 * Session route: the only backend calls that go through this app's server.
 *
 * These endpoints need the backend refresh token, which lives in the HTTP-only
 * session cookie and is never readable by browser code. The route adds it on
 * the server. Every other API call goes straight from the browser to the
 * backend; this is not a general proxy and answers 404 for any other path.
 */

/** Which method each session endpoint accepts. */
const ALLOWED_METHODS: Record<string, string> = {
  "auth/sessions": "GET",
  "auth/change-password": "POST",
  "auth/set-password": "POST",
  "auth/sessions/logout-others": "POST",
};

/** A 401 with a specific message here is a wrong current password, not an expired session. */
const BUSINESS_401_PATHS = new Set(["auth/change-password"]);

function isGenericUnauthorizedPayload(payload: unknown): boolean {
  if (!payload) return true;
  const msg = extractBackendErrorMessage(payload, "").trim().toLowerCase();
  return msg === "" || msg === "unauthorized";
}

function parseJsonSafe(rawText: string): unknown {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return { message: rawText };
  }
}

async function handleSessionRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const joinedPath = path.join("/");

  if (!SESSION_AUTH_PATHS.has(joinedPath) || ALLOWED_METHODS[joinedPath] !== req.method) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const resolved = await resolveServerAccessToken(req, { allowTelegramFallback: true });
  const { jwt, isHttps } = resolved;
  let { accessToken, updatedJwt, clearCookie } = resolved;

  if (!jwt?.refreshToken) {
    const res = NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
    return res;
  }

  const targetUrl = new URL(`${getBackendApiUrl()}/${joinedPath}`);
  req.nextUrl.searchParams.forEach((value, key) => targetUrl.searchParams.append(key, value));

  let bodyText: string | undefined;
  if (req.method === "GET") {
    // Lets the backend mark which listed session is this device's.
    targetUrl.searchParams.set("refreshToken", jwt.refreshToken);
    if (jwt.deviceId && !targetUrl.searchParams.has("deviceId")) {
      targetUrl.searchParams.set("deviceId", jwt.deviceId);
    }
  } else {
    let parsed: Record<string, unknown> = {};
    const rawBody = await req.text();
    if (rawBody) {
      try {
        parsed = JSON.parse(rawBody) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
    parsed.refreshToken = jwt.refreshToken;
    if (joinedPath === "auth/sessions/logout-others" && jwt.deviceId && !parsed.deviceId) {
      parsed.deviceId = jwt.deviceId;
    }
    bodyText = JSON.stringify(parsed);
  }

  const timeoutMs = resolveSessionRouteTimeoutMs();
  const send = (bearerToken: string | null) => {
    const headers = new Headers({ "Cache-Control": "no-store, no-cache" });
    if (bodyText !== undefined) headers.set("Content-Type", "application/json");
    const acceptLang = req.headers.get("accept-language");
    if (acceptLang) headers.set("Accept-Language", acceptLang);
    const forwardedFor = req.headers.get("x-forwarded-for");
    if (forwardedFor) headers.set("X-Forwarded-For", forwardedFor);
    if (bearerToken) headers.set("Authorization", `Bearer ${bearerToken}`);
    return fetchWithTimeout(
      targetUrl.toString(),
      { method: req.method, headers, body: bodyText, cache: "no-store" },
      timeoutMs,
    );
  };

  const upstreamFailure = async (err: unknown) => {
    const isAbort = err instanceof Error && err.name === "AbortError";
    const res = NextResponse.json(
      { message: isAbort ? "Upstream request timed out" : "Backend service unavailable" },
      { status: isAbort ? 504 : 502 },
    );
    await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
    return res;
  };

  let backendResponse: Response;
  try {
    backendResponse = await send(accessToken);
  } catch (err) {
    return upstreamFailure(err);
  }

  let preParsed401Text: string | null = null;
  let sessionStillValidOn401 = false;

  if (backendResponse.status === 401) {
    if (BUSINESS_401_PATHS.has(joinedPath)) {
      const candidateText = await backendResponse.text();
      if (!isGenericUnauthorizedPayload(parseJsonSafe(candidateText))) {
        preParsed401Text = candidateText;
        sessionStillValidOn401 = true;
      }
    }

    if (!sessionStillValidOn401) {
      // The access token was rejected: refresh it from the cookie and retry once.
      const refreshed = await resolveServerAccessToken(req, {
        forceRefresh: true,
        allowTelegramFallback: true,
      });
      if (refreshed.accessToken) {
        accessToken = refreshed.accessToken;
        updatedJwt = refreshed.updatedJwt;
        clearCookie = refreshed.clearCookie;
        try {
          backendResponse = await send(accessToken);
        } catch (err) {
          return upstreamFailure(err);
        }
      } else {
        updatedJwt = null;
        clearCookie = true;
      }
    }
  }

  const rawText = preParsed401Text ?? (await backendResponse.text());
  const parsedPayload = parseJsonSafe(rawText);
  const responseBody = backendResponse.ok ? unwrapBackendData(parsedPayload) : parsedPayload;

  const res = NextResponse.json(responseBody ?? null, {
    status: backendResponse.status,
    ...(sessionStillValidOn401 ? { headers: { "x-auth-session-valid": "true" } } : {}),
  });
  await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
  return res;
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleSessionRequest(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleSessionRequest(req, context);
}

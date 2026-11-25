import { NextRequest, NextResponse } from "next/server";
import type { JWT } from "next-auth/jwt";
import {
  extractBackendErrorDetails,
  fetchWithTimeout,
  getBackendApiUrl,
  unwrapBackendData,
} from "@/lib/auth/backend-fetch";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";

const ALLOWED_PATH_PATTERN = /^[a-zA-Z0-9/_-]+$/;

const FORBIDDEN_EXACT_PATHS = new Set([
  "auth/login",
  "auth/register",
  "auth/refresh",
  "auth/logout",
  "auth/verify-otp",
  "auth/telegram/start",
  "auth/telegram/complete",
  "metrics",
]);

const FORBIDDEN_PREFIXES = ["admin/", "telegram/", "sms/"];

/**
 * Endpoints that legitimately return HTTP 401 for business-logic validation
 * (e.g., wrong current password, wrong withdrawal password, invalid OTP)
 * while the user's JWT session is still completely valid.
 */
const BUSINESS_401_PATHS = new Set([
  "auth/change-password",
  "auth/set-password",
  "auth/reset-password",
  "auth/telegram/link",
  "withdrawals",
]);

function isForbiddenPath(joinedPath: string): boolean {
  if (FORBIDDEN_EXACT_PATHS.has(joinedPath) || joinedPath === "admin") {
    return true;
  }
  return FORBIDDEN_PREFIXES.some((prefix) => joinedPath.startsWith(prefix));
}

function isBusiness401Error(joinedPath: string, parsedPayload: unknown): boolean {
  if (!BUSINESS_401_PATHS.has(joinedPath)) return false;
  const details = extractBackendErrorDetails(parsedPayload, "");
  const lower = details.message.toLowerCase();
  // NestJS JwtAuthGuard throws "Unauthorized" (or "Invalid token") when JWT itself fails.
  if (!lower || lower === "unauthorized" || lower.includes("jwt") || lower.includes("token expired")) {
    return false;
  }
  return true;
}

function getUpstreamTimeoutMs(joinedPath: string): number {
  if (
    joinedPath === "deposits" ||
    joinedPath.startsWith("deposits/verification-attempts/")
  ) {
    return 65_000;
  }
  return 20_000;
}

function buildTargetUrl(
  req: NextRequest,
  joinedPath: string,
  activeJwt: JWT | null,
): URL {
  const targetUrl = new URL(`${getBackendApiUrl()}/${joinedPath}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  // Inject server-side refreshToken for session inspection without exposing it to browser JS
  if (req.method === "GET" && joinedPath === "auth/sessions" && activeJwt?.refreshToken) {
    targetUrl.searchParams.set("refreshToken", activeJwt.refreshToken);
    if (activeJwt.deviceId && !targetUrl.searchParams.has("deviceId")) {
      targetUrl.searchParams.set("deviceId", activeJwt.deviceId);
    }
  }

  return targetUrl;
}

function buildBodyPayload(
  method: string,
  joinedPath: string,
  rawBodyText: string | undefined,
  rawBinaryBody: ArrayBuffer | undefined,
  activeJwt: JWT | null,
): BodyInit | undefined {
  if (method === "GET" || method === "HEAD") return undefined;
  if (rawBinaryBody !== undefined) return rawBinaryBody;

  const shouldInjectSessionSecrets =
    (joinedPath === "auth/change-password" ||
      joinedPath === "auth/set-password" ||
      joinedPath === "auth/sessions/logout-others") &&
    Boolean(activeJwt?.refreshToken);

  if (shouldInjectSessionSecrets && activeJwt?.refreshToken) {
    let parsed: Record<string, unknown> = {};
    if (rawBodyText) {
      try {
        parsed = JSON.parse(rawBodyText) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
    parsed.refreshToken = activeJwt.refreshToken;
    if (
      joinedPath === "auth/sessions/logout-others" &&
      activeJwt.deviceId &&
      !parsed.deviceId
    ) {
      parsed.deviceId = activeJwt.deviceId;
    }
    return JSON.stringify(parsed);
  }

  return rawBodyText || undefined;
}

async function handleProxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const joinedPath = path.join("/");

  if (
    !joinedPath ||
    joinedPath.includes("..") ||
    !ALLOWED_PATH_PATTERN.test(joinedPath)
  ) {
    return NextResponse.json(
      { message: "Invalid API path" },
      { status: 400 },
    );
  }

  // Prevent clients from bypassing NextAuth session management or accessing internal/admin routes
  if (isForbiddenPath(joinedPath)) {
    return NextResponse.json(
      { message: "Forbidden API path" },
      { status: 403 },
    );
  }

  const resolved = await resolveServerAccessToken(req, {
    allowTelegramFallback: true,
  });

  if (resolved.blockedReason) {
    const blockedRes = NextResponse.json(
      {
        success: false,
        error: {
          statusCode: 403,
          code: "USER_BLOCKED",
          message: resolved.blockedReason,
          reason: resolved.blockedReason,
        },
      },
      { status: 403 },
    );
    await applySessionCookieUpdates(blockedRes, null, true);
    return blockedRes;
  }

  let activeJwt = resolved.jwt;
  let { accessToken, updatedJwt, clearCookie } = resolved;

  const contentType = req.headers.get("content-type") || "";
  const isMultipart = contentType.toLowerCase().includes("multipart/form-data");

  let rawBodyText: string | undefined;
  let rawBinaryBody: ArrayBuffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    if (isMultipart) {
      rawBinaryBody = await req.arrayBuffer();
    } else {
      rawBodyText = await req.text();
    }
  }

  const buildForwardHeaders = (bearerToken: string | null, hasBody: boolean) => {
    const headers = new Headers();
    if (contentType) {
      headers.set("Content-Type", contentType);
    } else if (hasBody) {
      headers.set("Content-Type", "application/json");
    }

    const idempotencyKey = req.headers.get("idempotency-key");
    if (idempotencyKey) {
      headers.set("Idempotency-Key", idempotencyKey);
    }

    const acceptLang = req.headers.get("accept-language");
    if (acceptLang) {
      headers.set("Accept-Language", acceptLang);
    }

    const userAgent = req.headers.get("user-agent");
    if (userAgent) {
      headers.set("User-Agent", userAgent);
    }

    if (bearerToken) {
      headers.set("Authorization", `Bearer ${bearerToken}`);
    }

    return headers;
  };

  const timeoutMs = getUpstreamTimeoutMs(joinedPath);

  const executeUpstream = async (currentJwt: JWT | null, bearer: string | null) => {
    const targetUrl = buildTargetUrl(req, joinedPath, currentJwt);
    const body = buildBodyPayload(req.method, joinedPath, rawBodyText, rawBinaryBody, currentJwt);
    return fetchWithTimeout(
      targetUrl.toString(),
      {
        method: req.method,
        headers: buildForwardHeaders(bearer, body !== undefined),
        body,
        cache: "no-store",
      },
      timeoutMs,
    );
  };

  let backendResponse: Response;
  try {
    backendResponse = await executeUpstream(activeJwt, accessToken);
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      { message: isAbort ? "Upstream request timed out" : "Backend service unavailable" },
      { status: isAbort ? 504 : 502 },
    );
  }

  let rawText = await backendResponse.text();
  let parsedPayload: unknown = null;
  if (rawText) {
    try {
      parsedPayload = JSON.parse(rawText);
    } catch {
      parsedPayload = { message: rawText };
    }
  }

  let sessionRemainsValidOn401 = false;

  // If backend returned 401 and we have an authenticated session:
  // 1) If it is a known business-logic 401 (e.g., wrong password or invalid OTP),
  //    do NOT revoke/clear the session or retry with refresh.
  // 2) Otherwise, force one server-side refresh & retry with freshly rebuilt URL/body
  //    so rotated refreshToken is injected properly.
  if (backendResponse.status === 401 && activeJwt) {
    if (isBusiness401Error(joinedPath, parsedPayload)) {
      sessionRemainsValidOn401 = true;
    } else {
      const refreshed = await resolveServerAccessToken(req, {
        forceRefresh: true,
        allowTelegramFallback: true,
      });

      if (refreshed.blockedReason) {
        const blockedRes = NextResponse.json(
          {
            success: false,
            error: {
              statusCode: 403,
              code: "USER_BLOCKED",
              message: refreshed.blockedReason,
              reason: refreshed.blockedReason,
            },
          },
          { status: 403 },
        );
        await applySessionCookieUpdates(blockedRes, null, true);
        return blockedRes;
      }

      if (refreshed.accessToken && refreshed.jwt) {
        accessToken = refreshed.accessToken;
        activeJwt = refreshed.jwt;
        updatedJwt = refreshed.updatedJwt;
        clearCookie = refreshed.clearCookie;

        try {
          backendResponse = await executeUpstream(activeJwt, accessToken);
          rawText = await backendResponse.text();
          parsedPayload = null;
          if (rawText) {
            try {
              parsedPayload = JSON.parse(rawText);
            } catch {
              parsedPayload = { message: rawText };
            }
          }
          if (backendResponse.status === 401 && isBusiness401Error(joinedPath, parsedPayload)) {
            sessionRemainsValidOn401 = true;
          }
        } catch (error) {
          const isAbort = error instanceof Error && error.name === "AbortError";
          return NextResponse.json(
            { message: isAbort ? "Upstream request timed out" : "Backend service unavailable" },
            { status: isAbort ? 504 : 502 },
          );
        }
      } else {
        updatedJwt = null;
        clearCookie = true;
      }
    }
  }

  // Unwrap NestJS SuccessResponseInterceptor { success: true, data, meta } on 2xx responses
  let responseBody: unknown = parsedPayload;
  if (backendResponse.ok) {
    const preservePagination = req.headers.get("x-paginated") === "true";
    const envelope = parsedPayload as {
      success?: boolean;
      data?: unknown;
      meta?: { pagination?: unknown };
    } | null;
    if (
      preservePagination &&
      envelope &&
      envelope.success === true &&
      envelope.meta?.pagination
    ) {
      responseBody = {
        items: envelope.data ?? [],
        pagination: envelope.meta.pagination,
      };
    } else {
      responseBody = unwrapBackendData(parsedPayload);
    }
  }

  const responseHeaders = new Headers();
  for (const headerName of [
    "retry-after",
    "x-ratelimit-remaining",
    "x-ratelimit-reset",
    "x-request-id",
  ]) {
    const val = backendResponse.headers.get(headerName);
    if (val) responseHeaders.set(headerName, val);
  }
  if (sessionRemainsValidOn401) {
    responseHeaders.set("x-auth-session-valid", "true");
  }

  const res = NextResponse.json(responseBody ?? null, {
    status: backendResponse.status,
    headers: responseHeaders,
  });

  await applySessionCookieUpdates(res, updatedJwt, clearCookie);
  return res;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxyRequest(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxyRequest(req, context);
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxyRequest(req, context);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxyRequest(req, context);
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handleProxyRequest(req, context);
}

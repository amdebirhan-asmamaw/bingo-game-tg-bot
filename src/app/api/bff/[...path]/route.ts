import { NextRequest, NextResponse } from "next/server";
import {
  getBackendApiUrl,
  unwrapBackendData,
} from "@/lib/auth/backend-fetch";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";
import { isPublicOptionalAuthGetPath } from "@/lib/auth/bff-public-paths";

const ALLOWED_PATH_PATTERN = /^[a-zA-Z0-9/_-]+$/;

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

  // Prevent clients from bypassing NextAuth session management via direct token endpoints
  if (
    joinedPath === "auth/login" ||
    joinedPath === "auth/register" ||
    joinedPath === "auth/refresh" ||
    joinedPath === "auth/telegram/start" ||
    joinedPath === "auth/telegram/complete"
  ) {
    return NextResponse.json(
      { message: "Use NextAuth session endpoints for authentication" },
      { status: 403 },
    );
  }

  const resolved = await resolveServerAccessToken(req, {
    allowTelegramFallback: true,
  });

  const { jwt, isHttps } = resolved;
  let { accessToken, updatedJwt, clearCookie } = resolved;

  const targetUrl = new URL(`${getBackendApiUrl()}/${joinedPath}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    targetUrl.searchParams.append(key, value);
  });

  // Inject server-side refreshToken for session inspection without exposing it to browser JS
  if (req.method === "GET" && joinedPath === "auth/sessions" && jwt?.refreshToken) {
    targetUrl.searchParams.set("refreshToken", jwt.refreshToken);
    if (jwt.deviceId && !targetUrl.searchParams.has("deviceId")) {
      targetUrl.searchParams.set("deviceId", jwt.deviceId);
    }
  }

  let bodyText: string | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    const rawBody = await req.text();
    const shouldInjectSessionSecrets =
      (joinedPath === "auth/change-password" ||
        joinedPath === "auth/set-password" ||
        joinedPath === "auth/sessions/logout-others") &&
      Boolean(jwt?.refreshToken);

    if (shouldInjectSessionSecrets && jwt?.refreshToken) {
      let parsed: Record<string, unknown> = {};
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
    } else if (rawBody) {
      bodyText = rawBody;
    }
  }

  const buildForwardHeaders = (bearerToken: string | null) => {
    const headers = new Headers();
    const contentType = req.headers.get("content-type");
    if (contentType) {
      headers.set("Content-Type", contentType);
    } else if (bodyText !== undefined) {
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

    const forwardedFor = req.headers.get("x-forwarded-for");
    if (forwardedFor) {
      headers.set("X-Forwarded-For", forwardedFor);
    }

    if (bearerToken) {
      headers.set("Authorization", `Bearer ${bearerToken}`);
    }

    return headers;
  };

  let backendResponse = await fetch(targetUrl.toString(), {
    method: req.method,
    headers: buildForwardHeaders(accessToken),
    body: bodyText,
    cache: "no-store",
  });

  // If backend returned 401 and we have an authenticated session, force one server-side refresh & retry
  if (backendResponse.status === 401 && jwt) {
    const refreshed = await resolveServerAccessToken(req, {
      forceRefresh: true,
      allowTelegramFallback: true,
    });

    if (refreshed.accessToken) {
      accessToken = refreshed.accessToken;
      updatedJwt = refreshed.updatedJwt;
      clearCookie = refreshed.clearCookie;

      backendResponse = await fetch(targetUrl.toString(), {
        method: req.method,
        headers: buildForwardHeaders(accessToken),
        body: bodyText,
        cache: "no-store",
      });

      if (
        backendResponse.status === 401 &&
        req.method === "GET" &&
        isPublicOptionalAuthGetPath(joinedPath)
      ) {
        updatedJwt = null;
        clearCookie = true;
        backendResponse = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: buildForwardHeaders(null),
          cache: "no-store",
        });
      }
    } else {
      updatedJwt = null;
      clearCookie = true;
      // OptionalJwtAuthGuard rejects invalid Bearer tokens with 401 even for public routes.
      // Retry anonymously so unauthenticated/expired sessions don't loop 401s on public GETs.
      if (req.method === "GET" && isPublicOptionalAuthGetPath(joinedPath)) {
        backendResponse = await fetch(targetUrl.toString(), {
          method: req.method,
          headers: buildForwardHeaders(null),
          cache: "no-store",
        });
      }
    }
  }

  const rawText = await backendResponse.text();
  let parsedPayload: unknown = null;
  if (rawText) {
    try {
      parsedPayload = JSON.parse(rawText);
    } catch {
      parsedPayload = { message: rawText };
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

  const res = NextResponse.json(responseBody ?? null, {
    status: backendResponse.status,
  });

  await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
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

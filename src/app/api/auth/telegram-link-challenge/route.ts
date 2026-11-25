import { NextRequest, NextResponse } from "next/server";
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
import type { User } from "@/features/auth/auth.types";

/**
 * Initiates Telegram account linking inside the Mini App using the backend's
 * existing `POST /auth/telegram/start` (`initData` WebApp HMAC verification)
 * WITHOUT switching the caller's current NextAuth session.
 */
export async function POST(req: NextRequest) {
  const { accessToken, jwt, updatedJwt, clearCookie } = await resolveServerAccessToken(req, {
    allowTelegramFallback: false,
  });

  if (!accessToken || !jwt?.user?.id) {
    const res = NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await applySessionCookieUpdates(res, null, clearCookie);
    return res;
  }

  let body: {
    initData?: string;
    deviceId?: string;
    platform?: string;
    deviceLabel?: string;
    userAgent?: string;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const initData = body.initData?.trim();
  if (!initData) {
    return NextResponse.json(
      { message: "Open Friends Bingo inside Telegram to link your Telegram account." },
      { status: 400 },
    );
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetchWithTimeout(
      `${getBackendApiUrl()}/auth/telegram/start`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData,
          ...(body.deviceId ? { deviceId: body.deviceId } : {}),
          ...(body.platform ? { platform: body.platform } : {}),
          ...(body.deviceLabel ? { deviceLabel: body.deviceLabel } : {}),
          ...(body.userAgent ? { userAgent: body.userAgent } : {}),
        }),
        cache: "no-store",
      },
      15_000,
    );
  } catch {
    return NextResponse.json({ message: "Backend service unavailable" }, { status: 502 });
  }

  const raw = await backendResponse.json().catch(() => null);
  if (!backendResponse.ok) {
    const err = extractBackendErrorDetails(raw, "Failed to verify Telegram account");
    const res = NextResponse.json(
      { message: err.message, code: err.code },
      { status: backendResponse.status },
    );
    await applySessionCookieUpdates(res, updatedJwt, clearCookie);
    return res;
  }

  const data = unwrapBackendData<{
    status: "authenticated" | "needs_phone";
    ticket?: string;
    expiresAt?: string;
    user?: User;
  }>(raw);

  if (data?.status === "needs_phone" && data.ticket) {
    const res = NextResponse.json({
      status: "needs_phone",
      ticket: data.ticket,
      expiresAt: data.expiresAt || "",
    });
    await applySessionCookieUpdates(res, updatedJwt, clearCookie);
    return res;
  }

  if (data?.status === "authenticated" && data.user) {
    if (data.user.id !== jwt.user.id) {
      const res = NextResponse.json(
        { message: "This Telegram account is already linked to another user." },
        { status: 409 },
      );
      await applySessionCookieUpdates(res, updatedJwt, clearCookie);
      return res;
    }
    const res = NextResponse.json({ status: "already_linked", user: data.user });
    await applySessionCookieUpdates(res, updatedJwt, clearCookie);
    return res;
  }

  const res = NextResponse.json({ message: "Unexpected Telegram verification response" }, { status: 502 });
  await applySessionCookieUpdates(res, updatedJwt, clearCookie);
  return res;
}

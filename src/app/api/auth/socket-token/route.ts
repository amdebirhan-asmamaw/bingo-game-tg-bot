import { NextRequest, NextResponse } from "next/server";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";

/**
 * The backend access token for the browser (socket handshake and direct API
 * calls). `?refresh=1` forces a refresh from the cookie: the backend rejected
 * a token the cookie still considers fresh (e.g. a revoked session).
 */
export async function GET(req: NextRequest) {
  const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";
  const { accessToken, updatedJwt, clearCookie, isHttps } = await resolveServerAccessToken(req, {
    allowTelegramFallback: true,
    forceRefresh,
  });

  const res = NextResponse.json(
    { token: accessToken || "" },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    },
  );

  await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
  return res;
}

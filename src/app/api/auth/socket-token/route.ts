import { NextRequest, NextResponse } from "next/server";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";

export async function GET(req: NextRequest) {
  const { accessToken, updatedJwt, clearCookie, isHttps } = await resolveServerAccessToken(req, {
    allowTelegramFallback: true,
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

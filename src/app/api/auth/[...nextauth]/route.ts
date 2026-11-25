import NextAuth from "next-auth";
import { NextResponse, type NextRequest } from "next/server";
import { buildAuthOptions } from "@/lib/auth/next-auth";
import {
  getExpiredSessionCookieHeaders,
  isHttpsSessionRequest,
} from "@/lib/auth/session-cookie";

async function handler(
  req: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  const params = await context.params;
  const isHttps = isHttpsSessionRequest(req);
  const authHandler = NextAuth(buildAuthOptions(isHttps));
  const response = (await authHandler(req, context)) as Response;

  if (params.nextauth?.includes("signout") && req.method === "POST") {
    const nextRes = new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(response.headers),
    });
    for (const expired of getExpiredSessionCookieHeaders(isHttps)) {
      nextRes.cookies.set(expired.name, expired.value, expired.options);
    }
    return nextRes;
  }

  return response;
}

export { handler as GET, handler as POST };

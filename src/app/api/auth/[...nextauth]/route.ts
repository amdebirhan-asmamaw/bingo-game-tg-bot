import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { buildAuthOptions } from "@/lib/auth/next-auth";
import { isHttpsSessionRequest } from "@/lib/auth/session-cookie";

async function handler(
  req: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  const isHttps = isHttpsSessionRequest(req);
  const authHandler = NextAuth(buildAuthOptions(isHttps));
  return authHandler(req, context);
}

export { handler as GET, handler as POST };

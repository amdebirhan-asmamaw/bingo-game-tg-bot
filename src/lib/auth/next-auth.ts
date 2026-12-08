import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { requireProductionAuthSecret } from "@/config/production-env.mjs";
import type { User } from "@/features/auth/auth.types";
import {
  extractBackendErrorCode,
  extractBackendErrorMessage,
  fetchWithTimeout,
  getBackendApiUrl,
  parseJwtExpiryMs,
  refreshBackendSession,
  unwrapBackendData,
  type BackendAuthPayload,
} from "./backend-fetch";
import { AUTH_ERROR, encodeAuthError } from "./auth-errors";
import {
  IS_HTTPS_SESSION,
  SESSION_COOKIE_NAME,
  resolveSessionCookieName,
  resolveSessionCookieOptions,
} from "./session-cookie";

export { IS_HTTPS_SESSION, SESSION_COOKIE_NAME };

export function getNextAuthSecret(): string {
  if (process.env.NODE_ENV === "production") return requireProductionAuthSecret();
  const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  // Development-only fallback.
  return "friends-bingo-dev-nextauth-secret-set-NEXTAUTH_SECRET-in-prod";
}

function toSafeUser(user: User): User {
  return {
    id: user.id,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    role: user.role,
    status: user.status,
    gamePushMode: user.gamePushMode,
    telegramId: user.telegramId ?? null,
    telegramUsername: user.telegramUsername ?? null,
    telegramFirstName: user.telegramFirstName ?? null,
    autoMarkGranted: Boolean(user.autoMarkGranted),
    autoBingoGranted: Boolean(user.autoBingoGranted),
    autoMarkEnabled: Boolean(user.autoMarkEnabled),
    autoBingoEnabled: Boolean(user.autoBingoEnabled),
    effectiveAutoMark: user.effectiveAutoMark,
    effectiveAutoBingo: user.effectiveAutoBingo,
    featureSettingsVersion: user.featureSettingsVersion,
    hasPassword: user.hasPassword,
    telegramLinked: Boolean(user.telegramLinked ?? user.telegramId),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    wallet: user.wallet ?? null,
  };
}

/** Sign-in requests must fail fast instead of leaving the app on its splash screen. */
const AUTH_REQUEST_TIMEOUT_MS = 15_000;

/**
 * POST to the backend from `authorize()`. Errors are thrown as encoded strings
 * (`auth-errors.ts`): NextAuth only forwards `error.message` to the client.
 */
async function postAuth(path: string, body: Record<string, unknown>, fallbackMessage: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${getBackendApiUrl()}${path}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      },
      AUTH_REQUEST_TIMEOUT_MS,
    );
  } catch {
    throw new Error(encodeAuthError(AUTH_ERROR.UNAVAILABLE));
  }
  const raw = await response.json().catch(() => null);
  if (!response.ok) {
    const code = extractBackendErrorCode(raw);
    const message = extractBackendErrorMessage(raw, fallbackMessage);
    if (code === AUTH_ERROR.USER_BLOCKED || code === AUTH_ERROR.PHONE_NOT_SUPPORTED) {
      throw new Error(encodeAuthError(code, message));
    }
    if (
      response.status === 404 ||
      /^Cannot (?:POST|GET) \//i.test(message)
    ) {
      throw new Error(encodeAuthError(AUTH_ERROR.ROUTE_UNAVAILABLE, message));
    }
    if (response.status >= 502) {
      throw new Error(encodeAuthError(AUTH_ERROR.UNAVAILABLE));
    }
    throw new Error(message);
  }
  return raw;
}

export function buildAuthOptions(isHttps = IS_HTTPS_SESSION): NextAuthOptions {
  return {
    secret: getNextAuthSecret(),
    useSecureCookies: isHttps,
    logger: {
      error(code) {
        console.error("[next-auth]", code);
      },
      warn(code) {
        console.warn("[next-auth]", code);
      },
    },
    session: {
      strategy: "jwt",
      maxAge: 30 * 24 * 60 * 60, // 30 days (backed by NestJS refresh token)
    },
    cookies: {
      sessionToken: {
        name: resolveSessionCookieName(isHttps),
        options: resolveSessionCookieOptions(isHttps),
      },
    },
    pages: {
      signIn: "/",
    },
    providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Phone & Password",
      credentials: {
        phoneNumber: { label: "Phone Number", type: "text" },
        password: { label: "Password", type: "password" },
        deviceId: { label: "Device ID", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.phoneNumber || !credentials?.password) {
          throw new Error("Phone number and password are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const raw = await postAuth(
          "/auth/login",
          {
            phoneNumber: credentials.phoneNumber,
            password: credentials.password,
            ...(deviceId ? { deviceId } : {}),
          },
          "Invalid phone number or password",
        );

        const data = unwrapBackendData<BackendAuthPayload>(raw);
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid authentication response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
        };
      },
    }),

    CredentialsProvider({
      id: "register",
      name: "Register Account",
      credentials: {
        fullName: { label: "Full Name", type: "text" },
        phoneNumber: { label: "Phone Number", type: "text" },
        password: { label: "Password", type: "password" },
        otp: { label: "OTP", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
      },
      async authorize(credentials) {
        if (
          !credentials?.fullName ||
          !credentials?.phoneNumber ||
          !credentials?.password ||
          !credentials?.otp
        ) {
          throw new Error("All registration fields are required");
        }

        const deviceId = credentials.deviceId?.trim() || undefined;
        const raw = await postAuth(
          "/auth/register",
          {
            fullName: credentials.fullName.trim(),
            phoneNumber: credentials.phoneNumber,
            password: credentials.password,
            otp: credentials.otp.trim(),
            ...(deviceId ? { deviceId } : {}),
          },
          "Registration failed",
        );

        const data = unwrapBackendData<BackendAuthPayload>(raw);
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid registration response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
        };
      },
    }),

    CredentialsProvider({
      id: "telegram",
      name: "Telegram Mini App",
      credentials: {
        initData: { label: "Init Data", type: "text" },
        deviceId: { label: "Device ID", type: "text" },
      },
      async authorize(credentials) {
        const initData = credentials?.initData?.trim() || "";
        const deviceId = credentials?.deviceId?.trim() || undefined;
        if (!initData) {
          throw new Error("Open Friends Bingo inside Telegram to use Telegram sign-in.");
        }

        const raw = await postAuth(
          "/auth/telegram/start",
          { initData, ...(deviceId ? { deviceId } : {}) },
          "Telegram authentication failed",
        );

        const data = unwrapBackendData<{
          status: "authenticated" | "needs_phone";
          ticket?: string;
          expiresAt?: string;
          accessToken?: string;
          refreshToken?: string;
          user?: User;
          welcomeBonusCartelasAwarded?: number;
          welcomeBonusDeniedReason?: string | null;
        }>(raw);

        if (data?.status === "needs_phone" && data.ticket) {
          // Not linked yet: hand the challenge ticket to the client's connect view.
          throw new Error(encodeAuthError(AUTH_ERROR.NEEDS_PHONE, data.ticket, data.expiresAt || ""));
        }

        if (
          data?.status !== "authenticated" ||
          !data.accessToken ||
          !data.refreshToken ||
          !data.user
        ) {
          throw new Error("Unexpected Telegram auth response");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
        };
      },
    }),

    CredentialsProvider({
      id: "telegram-contact",
      name: "Telegram Contact Link",
      credentials: {
        ticket: { label: "Ticket", type: "text" },
        contactResponse: { label: "Signed contact", type: "text" },
        password: { label: "Password", type: "password" },
        deviceId: { label: "Device ID", type: "text" },
      },
      async authorize(credentials) {
        const ticket = credentials?.ticket?.trim();
        if (!ticket) {
          throw new Error(encodeAuthError(AUTH_ERROR.TICKET_EXPIRED));
        }
        const contactResponse = credentials?.contactResponse?.trim() || undefined;
        const password = credentials?.password || undefined;
        const deviceId = credentials?.deviceId?.trim() || undefined;

        const raw = await postAuth(
          "/auth/telegram/complete-contact",
          {
            ticket,
            ...(contactResponse ? { contactResponse } : {}),
            ...(password ? { password } : {}),
            ...(deviceId ? { deviceId } : {}),
          },
          "Could not connect your Telegram account",
        );

        const data = unwrapBackendData<
          BackendAuthPayload & { status?: string; ticket?: string; expiresAt?: string }
        >(raw);
        if (data?.status === "pending") {
          // The contact shared in the bot chat hasn't reached the server yet.
          throw new Error(encodeAuthError(AUTH_ERROR.CONTACT_PENDING));
        }
        if (data?.status === "needs_password") {
          throw new Error(
            encodeAuthError(
              AUTH_ERROR.NEEDS_PASSWORD,
              data.ticket || ticket,
              data.expiresAt || "",
            ),
          );
        }
        if (!data?.accessToken || !data?.refreshToken || !data?.user) {
          throw new Error("Invalid link response from server");
        }

        const safeUser = toSafeUser(data.user);
        return {
          ...safeUser,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded: data.welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: data.welcomeBonusDeniedReason ?? null,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user, trigger }) {
      // Initial sign-in: store tokens exclusively inside encrypted HTTP-only NextAuth JWT
      if (user) {
        const {
          accessToken,
          refreshToken,
          deviceId,
          welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason,
          ...safeProfile
        } = user;

        return {
          ...token,
          accessToken,
          refreshToken,
          deviceId,
          accessTokenExpires: accessToken ? parseJwtExpiryMs(accessToken) : Date.now(),
          user: toSafeUser(safeProfile as User),
          welcomeBonusCartelasAwarded,
          welcomeBonusDeniedReason: welcomeBonusDeniedReason ?? null,
          error: undefined,
        };
      }

      // `update()` re-reads the signed-in user from the backend (never trust client data).
      if (trigger === "update") {
        if (token.accessToken) {
          try {
            const res = await fetchWithTimeout(
              `${getBackendApiUrl()}/users/me`,
              {
                headers: { Authorization: `Bearer ${token.accessToken}` },
                cache: "no-store",
              },
              5_000,
            );
            if (res.ok) {
              const raw = await res.json().catch(() => null);
              const freshUser = unwrapBackendData<User | null>(raw);
              if (freshUser?.id) {
                return { ...token, user: toSafeUser(freshUser) };
              }
            }
          } catch {
            // Keep existing token user on transient network failure
          }
        }
        return token;
      }

      // Return current token if access token is still fresh (30s buffer before expiry)
      if (
        token.accessToken &&
        token.accessTokenExpires &&
        Date.now() < token.accessTokenExpires - 30_000
      ) {
        return token;
      }

      // Access token expired or missing: attempt backend refresh rotation
      if (!token.refreshToken) {
        return {
          ...token,
          accessToken: undefined,
          refreshToken: undefined,
          error: "RefreshAccessTokenError",
        };
      }

      const refreshed = await refreshBackendSession(token.refreshToken, token.deviceId);
      if (!refreshed) {
        return {
          ...token,
          accessToken: undefined,
          refreshToken: undefined,
          error: "RefreshAccessTokenError",
        };
      }

      return {
        ...token,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken,
        accessTokenExpires: parseJwtExpiryMs(refreshed.accessToken),
        user: refreshed.user ? toSafeUser(refreshed.user) : token.user,
        error: undefined,
      };
    },

    async session({ session, token }) {
      // NEVER expose accessToken or refreshToken in the client session object
      const isValid = !token.error && Boolean(token.user && token.accessToken);
      return {
        ...session,
        user: isValid ? token.user : undefined,
        authenticated: isValid,
        welcomeBonusCartelasAwarded: token.welcomeBonusCartelasAwarded,
        welcomeBonusDeniedReason: token.welcomeBonusDeniedReason ?? null,
        error: token.error,
      };
    },
  },

  events: {
    async signOut({ token }) {
      if (token?.refreshToken) {
        try {
          await fetchWithTimeout(
            `${getBackendApiUrl()}/auth/logout`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                refreshToken: token.refreshToken,
                ...(token.deviceId ? { deviceId: token.deviceId } : {}),
              }),
            },
            AUTH_REQUEST_TIMEOUT_MS,
          );
        } catch {
          // Best-effort revocation on signOut
        }
      }
    },
  },
  };
}

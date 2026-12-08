/**
 * Validate URL settings without printing their values. The API base may include a path.
 * @param {string} name
 * @param {string[]} protocols
 * @param {boolean} [originOnly]
 */
function requireEndpoint(name, protocols, originOnly = false) {
  const value = process.env[name] ?? "";
  const url = URL.parse(value);
  const hostname = url?.hostname.replace(/\.$/, "") ?? "";
  const isLoopback = /(^|\.)localhost$|^127\.|^\[::ffff:7f[\da-f]{2}:/.test(hostname) ||
    ["0.0.0.0", "[::]", "[::1]"].includes(hostname);
  const isPlaceholder = hostname === "invalid" || hostname.endsWith(".invalid");

  if (
    !url || !protocols.includes(url.protocol) || !value.startsWith(`${url.protocol}//`) ||
    /[\s?#\\]/.test(value) || isLoopback || isPlaceholder || url.username || url.password ||
    (originOnly && url.pathname !== "/")
  ) {
    const expected = originOnly ? "origin" : "base URL";
    throw new Error(`${name} must be a non-loopback ${protocols.join(" or ")} ${expected} for production.`);
  }
}

export function validateProductionBuildEnv() {
  requireEndpoint("NEXT_PUBLIC_API_URL", ["https:"]);
  requireEndpoint("NEXT_PUBLIC_SOCKET_URL", ["https:", "wss:"], true);
  if (process.env.NEXT_PUBLIC_SOCKET_URL?.endsWith("/")) {
    throw new Error("NEXT_PUBLIC_SOCKET_URL must omit the trailing slash in production.");
  }
}

export function requireProductionAuthSecret() {
  const secret = process.env.NEXTAUTH_SECRET?.trim() ?? "";
  if (secret.length < 32 || /^(friends-bingo-dev-nextauth-secret|replace-)/i.test(secret)) {
    throw new Error("NEXTAUTH_SECRET must be set to a generated secret of at least 32 characters for production.");
  }
  return secret;
}

export function validateProductionRuntimeEnv() {
  requireEndpoint("NEXTAUTH_URL", ["https:"], true);
  requireProductionAuthSecret();
  if (process.env.BACKEND_API_URL) {
    requireEndpoint("BACKEND_API_URL", ["http:", "https:"]);
  }
}

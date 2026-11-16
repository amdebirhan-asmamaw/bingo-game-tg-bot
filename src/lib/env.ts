export const env = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_URL ?? "",
  /** Same-origin BFF proxy that attaches the session's bearer token. */
  apiProxyBaseUrl: "/api/proxy",
} as const;

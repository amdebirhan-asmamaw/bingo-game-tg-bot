const rawDisableInspect =
  process.env.NEXT_PUBLIC_DISABLE_INSPECT ?? process.env.NEXT_PUBLIC_DISABLE_DEVTOOLS;

export const env = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_URL ?? "",
  /** Same-origin BFF proxy that attaches the session's bearer token. */
  apiProxyBaseUrl: "/api/proxy",
  /**
   * Whether browser inspection, context menu, and devtools shortcuts are disabled.
   * Defaults to true if the environment variable is not provided or empty.
   */
  disableInspect:
    rawDisableInspect !== undefined && rawDisableInspect.trim() !== ""
      ? rawDisableInspect.trim().toLowerCase() !== "false" &&
        rawDisableInspect.trim().toLowerCase() !== "0" &&
        rawDisableInspect.trim().toLowerCase() !== "off"
      : true,
} as const;


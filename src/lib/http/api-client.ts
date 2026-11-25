import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";

const DEFAULT_BASE_URL = "/api/bff";
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly data: unknown;
  /** Backend machine-readable error code (e.g. `ALREADY_USED`, `USER_BLOCKED`), when provided. */
  public readonly code: string | null;
  /** Optional reason field (e.g. ban reason for `USER_BLOCKED`). */
  public readonly reason: string | null;
  /** Optional Retry-After header parsed as seconds. */
  public readonly retryAfterSeconds: number | null;
  public readonly response: { data: unknown; status: number };

  constructor(
    status: number,
    message: string,
    data?: unknown,
    retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data ?? null;
    this.code = extractErrorCode(data);
    this.reason = extractErrorReason(data);
    this.retryAfterSeconds = retryAfterSeconds;
    // Preserve `.response` shape for callers reading `err?.response?.data?.message`
    this.response = { data: this.data, status };
  }
}

export interface RequestOptions {
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  baseUrl?: string;
  cache?: RequestCache;
  timeoutMs?: number;
  /** When true, a 401 response will not trigger global session sign-out. */
  skipSessionExpiredHandler?: boolean;
}

export interface ApiResponse<T = unknown> {
  data: T;
  status: number;
}

function isInitDataWithinFreshnessWindow(initData: string, maxAgeSeconds = 7200): boolean {
  try {
    const params = new URLSearchParams(initData);
    const authDateStr = params.get("auth_date");
    if (!authDateStr) return false;
    const authDate = Number(authDateStr);
    if (Number.isNaN(authDate)) return false;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return authDate <= nowSeconds + 300 && nowSeconds - authDate <= maxAgeSeconds;
  } catch {
    return false;
  }
}

let sessionExpiredHandler: (() => void) | null = null;
let accountBlockedHandler: ((reason?: string | null) => void) | null = null;

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export function registerAccountBlockedHandler(
  handler: ((reason?: string | null) => void) | null,
): void {
  accountBlockedHandler = handler;
}

function buildRequestUrl(
  path: string,
  baseUrl: string,
  params?: RequestOptions["params"],
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const url = new URL(`${cleanBase}${cleanPath}`, origin);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function createRequestSignal(
  externalSignal?: AbortSignal,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      controller.abort(new ApiError(408, "Request timed out"));
    }, timeoutMs);
  }

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer !== undefined) clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
}

/** Backend errors arrive as `{ success: false, error: { message, code, reason?, details? } }`; unwrap that envelope. */
function unwrapErrorRecord(payload: unknown): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (record.error && typeof record.error === "object") {
    return record.error as Record<string, unknown>;
  }
  return record;
}

function extractErrorCode(payload: unknown): string | null {
  const record = unwrapErrorRecord(payload);
  return record && typeof record.code === "string" && record.code ? record.code : null;
}

function extractErrorReason(payload: unknown): string | null {
  const record = unwrapErrorRecord(payload);
  if (!record) return null;
  if (typeof record.reason === "string" && record.reason.trim()) return record.reason.trim();
  const details =
    record.details && typeof record.details === "object"
      ? (record.details as Record<string, unknown>)
      : null;
  if (typeof details?.reason === "string" && details.reason.trim()) return details.reason.trim();
  return null;
}

export function getApiErrorCode(err: unknown): string | null {
  return err instanceof ApiError ? err.code : null;
}

export function getReadableApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message.trim().length > 0) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

function extractErrorMessage(payload: unknown, status: number): string {
  const record = unwrapErrorRecord(payload);
  if (record) {
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
    if (Array.isArray(record.message) && record.message.length > 0) {
      return record.message.map(String).join(", ");
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
      return record.error;
    }
  }
  return `Request failed with status ${status}`;
}

function parseRetryAfter(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const asNum = Number(headerValue);
  if (Number.isFinite(asNum) && asNum >= 0) return Math.ceil(asNum);
  const asDate = Date.parse(headerValue);
  if (!Number.isNaN(asDate)) {
    return Math.max(0, Math.ceil((asDate - Date.now()) / 1000));
  }
  return null;
}

async function request<T = unknown>(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<ApiResponse<T>> {
  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const targetUrl = buildRequestUrl(path, baseUrl, options?.params);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options?.headers ?? {}),
  };

  // Provide fresh Telegram initData (<= 2h) so the BFF can perform bounded fallback
  // if the backend refresh token has been rotated/expired mid-session.
  if (typeof window !== "undefined") {
    const initData = getTelegramInitData();
    if (initData && isInitDataWithinFreshnessWindow(initData, 7200)) {
      headers["x-telegram-init-data"] = initData;
    }
  }

  const { signal, cleanup } = createRequestSignal(
    options?.signal,
    options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );

  try {
    const serializedBody =
      body === undefined ? undefined : isFormData ? (body as BodyInit) : JSON.stringify(body);

    const response = await fetch(targetUrl, {
      method,
      headers,
      body: serializedBody,
      credentials: "include",
      cache: options?.cache,
      signal,
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      const retryAfterSeconds = parseRetryAfter(response.headers.get("retry-after"));
      const apiErr = new ApiError(
        response.status,
        extractErrorMessage(parsed, response.status),
        parsed,
        retryAfterSeconds,
      );

      if (response.status === 403 && apiErr.code === "USER_BLOCKED" && accountBlockedHandler) {
        accountBlockedHandler(apiErr.reason || apiErr.message);
      } else if (
        response.status === 401 &&
        sessionExpiredHandler &&
        !options?.skipSessionExpiredHandler &&
        response.headers.get("x-auth-session-valid") !== "true"
      ) {
        sessionExpiredHandler();
      }

      throw apiErr;
    }

    return {
      data: parsed as T,
      status: response.status,
    };
  } finally {
    cleanup();
  }
}

export const apiClient = {
  get<T = unknown>(path: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return request<T>("GET", path, undefined, options);
  },
  post<T = unknown>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> {
    return request<T>("POST", path, body, options);
  },
  put<T = unknown>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> {
    return request<T>("PUT", path, body, options);
  },
  patch<T = unknown>(
    path: string,
    body?: unknown,
    options?: RequestOptions,
  ): Promise<ApiResponse<T>> {
    return request<T>("PATCH", path, body, options);
  },
  delete<T = unknown>(path: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return request<T>("DELETE", path, undefined, options);
  },
};

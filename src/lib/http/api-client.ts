import { accessToken } from "@/lib/auth/access-token";
import { isPublicOptionalAuthGetPath } from "@/lib/auth/bff-public-paths";
import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";
import {
  BFF_BASE_URL,
  isBusiness401,
  mustUseBff,
  normalizeApiPath,
  resolveDirectApiBase,
  unwrapSuccess,
} from "./api-routing";

const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly data: unknown;
  /** Backend machine-readable error code (e.g. `ALREADY_USED`), when provided. */
  public readonly code: string | null;
  public readonly response: { data: unknown; status: number };

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data ?? null;
    this.code = extractErrorCode(data);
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
  /** Paginated list: return `{ items, pagination }` instead of the bare array. */
  paginated?: boolean;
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
let blockedUserHandler: ((message?: string) => void) | null = null;

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export function registerBlockedUserHandler(handler: ((message?: string) => void) | null): void {
  blockedUserHandler = handler;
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

/** Backend errors arrive as `{ success: false, error: { message, code } }`; unwrap that envelope. */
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

export function getApiErrorCode(err: unknown): string | null {
  return err instanceof ApiError ? err.code : null;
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

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

function parseBody(rawText: string): unknown {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText);
  } catch {
    return rawText;
  }
}

function serializeBody(body: unknown, isFormData: boolean): BodyInit | undefined {
  return body === undefined ? undefined : isFormData ? (body as BodyInit) : JSON.stringify(body);
}

function failWith(status: number, parsed: unknown, sessionStillValid: boolean): never {
  const errorCode = extractErrorCode(parsed);
  const errorMessage = extractErrorMessage(parsed, status);
  if (status === 401 && !sessionStillValid && sessionExpiredHandler) {
    sessionExpiredHandler();
  } else if (status === 403 && errorCode === "USER_BLOCKED" && blockedUserHandler) {
    blockedUserHandler(errorMessage);
  }
  throw new ApiError(status, errorMessage, parsed);
}

function directApiBase(): string | null {
  return resolveDirectApiBase({
    apiUrl: process.env.NEXT_PUBLIC_API_URL,
    apiMode: process.env.NEXT_PUBLIC_API_MODE,
    isBrowser: typeof window !== "undefined",
  });
}

/** Through the Vercel BFF: the session cookie authenticates, the BFF unwraps. */
async function requestViaBff<T>(
  method: HttpMethod,
  path: string,
  body: unknown,
  options: RequestOptions | undefined,
  baseUrl: string,
): Promise<ApiResponse<T>> {
  const targetUrl = buildRequestUrl(path, baseUrl, options?.params);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options?.paginated ? { "x-paginated": "true" } : {}),
    ...(options?.headers ?? {}),
  };

  // Provide fresh Telegram initData (within backend's 24h window) so the BFF can perform bounded fallback
  // if the backend refresh token has been rotated/expired mid-session.
  if (typeof window !== "undefined") {
    const initData = getTelegramInitData();
    if (initData && isInitDataWithinFreshnessWindow(initData, 86400)) {
      headers["x-telegram-init-data"] = initData;
    }
  }

  const { signal, cleanup } = createRequestSignal(options?.signal, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      body: serializeBody(body, isFormData),
      credentials: "include",
      cache: options?.cache,
      signal,
    });
    const parsed = parseBody(await response.text());
    if (!response.ok) {
      failWith(response.status, parsed, response.headers.get("x-auth-session-valid") === "true");
    }
    return { data: parsed as T, status: response.status };
  } finally {
    cleanup();
  }
}

/**
 * Straight to the backend with the access token (no Vercel hop). Mirrors the
 * BFF: unwraps the success envelope, refreshes once on 401, keeps business
 * 401s from logging the user out, and lets public GETs fall back to anonymous.
 */
async function requestDirect<T>(
  method: HttpMethod,
  path: string,
  body: unknown,
  options: RequestOptions | undefined,
  apiBase: string,
): Promise<ApiResponse<T>> {
  const targetUrl = buildRequestUrl(path, apiBase, options?.params);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const serializedBody = serializeBody(body, isFormData);
  const normalizedPath = normalizeApiPath(path);
  const publicGet = method === "GET" && isPublicOptionalAuthGetPath(normalizedPath);

  const { signal, cleanup } = createRequestSignal(options?.signal, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const send = (token: string) => {
    const headers: Record<string, string> = {
      ...(serializedBody !== undefined && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...(options?.headers ?? {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(targetUrl, { method, headers, body: serializedBody, cache: options?.cache, signal });
  };

  try {
    let response = await send(await accessToken.get());
    let parsed = parseBody(await response.text());

    if (response.status === 401) {
      if (isBusiness401(method, normalizedPath, parsed)) {
        failWith(401, parsed, true);
      }
      // The token was rejected: refresh it from the session cookie and retry once.
      const refreshed = await accessToken.refresh();
      if (refreshed) {
        response = await send(refreshed);
        parsed = parseBody(await response.text());
      }
      // Signed out or the refresh failed: public reads still work anonymously.
      if (response.status === 401 && publicGet) {
        response = await send("");
        parsed = parseBody(await response.text());
      }
    }

    if (!response.ok) failWith(response.status, parsed, false);
    return { data: unwrapSuccess(parsed, Boolean(options?.paginated)) as T, status: response.status };
  } finally {
    cleanup();
  }
}

async function request<T = unknown>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<ApiResponse<T>> {
  // An explicit baseUrl (e.g. "" for Next routes) is always honoured.
  if (options?.baseUrl !== undefined) {
    return requestViaBff<T>(method, path, body, options, options.baseUrl);
  }
  const apiBase = directApiBase();
  if (apiBase && !mustUseBff(path)) {
    return requestDirect<T>(method, path, body, options, apiBase);
  }
  return requestViaBff<T>(method, path, body, options, BFF_BASE_URL);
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

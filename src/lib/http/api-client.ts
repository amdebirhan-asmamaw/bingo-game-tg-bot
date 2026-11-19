import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";

const DEFAULT_BASE_URL = "/api/bff";
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  public readonly status: number;
  public readonly data: unknown;
  public readonly response: { data: unknown; status: number };

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data ?? null;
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

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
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

function extractErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
    if (Array.isArray(record.message) && record.message.length > 0) {
      return String(record.message[0]);
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
      return record.error;
    }
  }
  return `Request failed with status ${status}`;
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
      if (response.status === 401 && sessionExpiredHandler) {
        sessionExpiredHandler();
      }
      throw new ApiError(
        response.status,
        extractErrorMessage(parsed, response.status),
        parsed,
      );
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

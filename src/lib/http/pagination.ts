import type { PaginatedResponse } from "@/types/pagination.types";

function toNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Normalizes a BFF list response (sent with `x-paginated: true`) into the app's
 * `PaginatedResponse`. The backend's pagination meta uses `totalItems`; plain
 * arrays are treated as a single page.
 */
export function toPaginated<T>(
  data: PaginatedResponse<T> | T[] | null | undefined,
  page: number,
  pageSize: number,
): PaginatedResponse<T> {
  if (Array.isArray(data)) {
    return { items: data, pagination: { page, pageSize, total: data.length, totalPages: 1 } };
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  const raw = (data?.pagination ?? {}) as Partial<PaginatedResponse<T>["pagination"]> & {
    totalItems?: number;
  };
  return {
    items,
    pagination: {
      page: toNumber(raw.page, page),
      pageSize: toNumber(raw.pageSize, pageSize),
      total: toNumber(raw.totalItems ?? raw.total, items.length),
      totalPages: toNumber(raw.totalPages, items.length > 0 ? 1 : 0),
    },
  };
}

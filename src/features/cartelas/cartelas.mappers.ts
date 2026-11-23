import type {
  CartelaBoardDto,
  CartelaCatalogItemDto,
  CartelaColumnDto,
  GameCartelaDto,
} from "@/features/games/contracts/backend.dto";
import type { Cartela, CartelaCatalogItem, CartelaStatus } from "./cartelas.types";

const COLUMN_KEYS = ["b", "i", "n", "g", "o"] as const;

/** A column cell as a number; FREE / empty / malformed → 0 (the evaluators treat index 12 as free). */
function toCellNumber(value: number | string | null | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toColumn(column: CartelaColumnDto | undefined): number[] {
  const source = Array.isArray(column) ? column : [];
  return Array.from({ length: 5 }, (_, row) => toCellNumber(source[row]));
}

/** `{ b, i, n, g, o }` → 5 columns × 5 rows (the shape `flattenCartelaMatrix` expects). */
export function columnsToMatrix(board: Partial<Record<(typeof COLUMN_KEYS)[number], CartelaColumnDto>>): number[][] {
  return COLUMN_KEYS.map((key) => toColumn(board[key]));
}

export function mapCatalogItem(dto: CartelaCatalogItemDto): CartelaCatalogItem {
  return { id: dto.id, cartelaNumber: Number(dto.number) };
}

/** The catalog is an array without paging params, `{ items }` with them. */
export function mapCatalog(raw: unknown): CartelaCatalogItem[] {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { items?: unknown[] } | null)?.items)
      ? (raw as { items: unknown[] }).items
      : [];
  return (list as CartelaCatalogItemDto[])
    .filter((item) => item && typeof item.id === "string")
    .map(mapCatalogItem)
    .sort((a, b) => a.cartelaNumber - b.cartelaNumber);
}

export function mapBoard(dto: CartelaBoardDto): { cartelaNumber: number; matrix: number[][] } {
  return { cartelaNumber: Number(dto.number), matrix: columnsToMatrix(dto) };
}

const CARTELA_STATUSES: ReadonlySet<CartelaStatus> = new Set([
  "REGISTERED",
  "WINNER",
  "BLOCKED",
  "CANCELLED",
]);

/** A registered GameCartela → domain Cartela. `id` is the GameCartela id (used for claims). */
export function mapGameCartela(dto: GameCartelaDto): Cartela {
  const status: CartelaStatus = dto.isWinner
    ? "WINNER"
    : CARTELA_STATUSES.has(dto.status)
      ? dto.status
      : "REGISTERED";
  return {
    id: dto.id,
    cartelaId: dto.cartelaId,
    sessionId: dto.gameSessionId,
    userId: dto.userId,
    cartelaNumber: Number(dto.cartela?.number ?? 0),
    status,
    matrix: columnsToMatrix(dto.cartela ?? {}),
    blockReason: dto.blockReason ?? null,
    activeNumberWhenBlocked: dto.activeNumberWhenBlocked ?? null,
  };
}

export function mapGameCartelas(raw: unknown): Cartela[] {
  if (!Array.isArray(raw)) return [];
  return (raw as GameCartelaDto[])
    .filter((item) => item && typeof item.id === "string" && item.status !== "CANCELLED")
    .map(mapGameCartela);
}

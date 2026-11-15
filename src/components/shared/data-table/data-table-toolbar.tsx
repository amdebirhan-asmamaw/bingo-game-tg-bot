"use client";

import type { ReactNode } from "react";

import type { DataTableSearch } from "./data-table.types";

type SearchableColumn = {
  getFilterValue: () => unknown;
  setFilterValue: (value: unknown) => void;
};

type SearchableTable = {
  getColumn: (columnId: string) => SearchableColumn | undefined;
};

type DataTableToolbarProps = {
  actions?: ReactNode;
  search?: DataTableSearch;
  table: SearchableTable;
};

export function DataTableToolbar({
  actions,
  search,
  table,
}: DataTableToolbarProps) {
  const column = search ? table.getColumn(search.columnId) : undefined;

  if (!search && !actions) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {column && search ? (
          <input
            type="search"
            value={(column.getFilterValue() as string | undefined) ?? ""}
            onChange={(event) => column.setFilterValue(event.target.value)}
            placeholder={search.placeholder ?? "Search..."}
            aria-label={search.placeholder ?? "Search table"}
            className="h-9 w-full max-w-sm rounded-xs border border-input bg-background px-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50"
          />
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

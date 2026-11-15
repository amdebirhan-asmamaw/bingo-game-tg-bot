"use client";

import type { PaginationState } from "@tanstack/react-table";
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { Button } from "@/components/ui/button";

type PaginatedTable = {
  firstPage: () => void;
  getCanNextPage: () => boolean;
  getCanPreviousPage: () => boolean;
  getPageCount: () => number;
  getRowCount: () => number;
  lastPage: () => void;
  nextPage: () => void;
  previousPage: () => void;
  setPageSize: (pageSize: number) => void;
  state: { pagination: PaginationState };
};

type DataTablePaginationProps = {
  pageSizeOptions: readonly number[];
  table: PaginatedTable;
};

export function DataTablePagination({
  pageSizeOptions,
  table,
}: DataTablePaginationProps) {
  const pageCount = Math.max(table.getPageCount(), 1);
  const pageNumber = Math.min(
    table.state.pagination.pageIndex + 1,
    pageCount,
  );
  const totalRows = table.getRowCount();
  const pageIndex = table.state.pagination.pageIndex;
  const pageSize = table.state.pagination.pageSize;

  const startRow = totalRows === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = Math.min((pageIndex + 1) * pageSize, totalRows);

  return (
    <div className="flex flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between w-full">
      <div className="flex items-center gap-4">
        <div className="flex-1 text-sm text-muted-foreground">
          Showing {startRow} to {endRow} of {totalRows} results
        </div>
        <label className="flex items-center gap-2">
          Rows per page
        <select
          value={table.state.pagination.pageSize}
          onChange={(event) => table.setPageSize(Number(event.target.value))}
          className="h-8 rounded-xs border border-input bg-background px-2 text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {pageSizeOptions.map((pageSize) => (
            <option key={pageSize} value={pageSize}>
              {pageSize}
            </option>
          ))}
        </select>
      </label>
      </div>

      <div className="flex items-center gap-2">
        <span className="mr-2 whitespace-nowrap">
          Page {pageNumber} of {pageCount}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => table.firstPage()}
          disabled={!table.getCanPreviousPage()}
        >
          <ChevronFirst aria-hidden="true" />
          <span className="sr-only">First page</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
        >
          <ChevronLeft aria-hidden="true" />
          <span className="sr-only">Previous page</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
        >
          <ChevronRight aria-hidden="true" />
          <span className="sr-only">Next page</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => table.lastPage()}
          disabled={!table.getCanNextPage()}
        >
          <ChevronLast aria-hidden="true" />
          <span className="sr-only">Last page</span>
        </Button>
      </div>
    </div>
  );
}

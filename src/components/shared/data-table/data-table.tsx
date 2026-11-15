"use client";

import { Fragment, useState } from "react";
import {
  useTable,
  type ExpandedState,
  type PaginationState,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from "@/lib/constants";

import { DataTablePagination } from "./data-table-pagination";
import { DataTableToolbar } from "./data-table-toolbar";
import {
  dataTableFeatures,
  type DataTableFeatures,
  type DataTableProps,
} from "./data-table.types";

export function DataTable<TData extends RowData>({
  columns,
  data,
  emptyState = "No results found.",
  getRowId,
  initialPageSize = DEFAULT_PAGE_SIZE,
  isLoading = false,
  manualPagination = false,
  manualSorting = false,
  onPaginationChange,
  onSortingChange,
  pageCount,
  rowCount,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  pagination,
  search,
  sorting,
  toolbarActions,
  expanded,
  onExpandedChange,
  getRowCanExpand,
  renderSubComponent,
}: DataTableProps<TData>) {
  const [internalPagination, setInternalPagination] = useState<PaginationState>(
    {
      pageIndex: 0,
      pageSize: initialPageSize,
    },
  );
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [internalExpanded, setInternalExpanded] = useState<ExpandedState>({});

  const table = useTable<DataTableFeatures, TData>({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    manualPagination,
    manualSorting,
    onPaginationChange: onPaginationChange ?? setInternalPagination,
    onSortingChange: onSortingChange ?? setInternalSorting,
    onExpandedChange: onExpandedChange ?? setInternalExpanded,
    getRowCanExpand,
    pageCount,
    rowCount,
    state: {
      pagination: pagination ?? internalPagination,
      sorting: sorting ?? internalSorting,
      expanded: expanded ?? internalExpanded,
    },
  });

  return (
    <div className="space-y-4">
      <DataTableToolbar
        table={table}
        search={search}
        actions={toolbarActions}
      />

      <div className="overflow-hidden rounded-xs border border-border/80 bg-card text-card-foreground shadow-xs">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className={cn(
                      header.column.columnDef.meta?.fixed &&
                        "sticky right-0 bg-background/50 z-20 border-l border-border shadow-[-4px_0_8px_rgba(0,0,0,0.04)]",
                      header.column.columnDef.meta?.className,
                    )}
                  >
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, rowIndex) => (
                  <TableRow key={`loading-${rowIndex}`}>
                    {columns.map((_, columnIndex) => (
                      <TableCell key={`loading-${rowIndex}-${columnIndex}`}>
                        <div className="h-4 animate-pulse rounded bg-muted" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : table.getRowModel().rows.map((row) => (
                  <Fragment key={row.id}>
                    <TableRow key={row.id} data-state={row.getIsExpanded() ? "expanded" : undefined}>
                      {row.getAllCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            cell.column.columnDef.meta?.fixed &&
                              "sticky right-0 bg-background group-hover:bg-muted group-data-[state=selected]:bg-muted z-10 border-l border-border shadow-[-4px_0_8px_rgba(0,0,0,0.04)]",
                            cell.column.columnDef.meta?.className,
                          )}
                        >
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                    {row.getIsExpanded() && renderSubComponent ? (
                      <TableRow
                        key={`${row.id}-sub`}
                        className="bg-muted/15 hover:bg-muted/20 border-b border-border transition-colors"
                      >
                        <TableCell
                          colSpan={row.getAllCells().length}
                          className="p-0"
                        >
                          {renderSubComponent(row)}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                ))}
            {!isLoading && table.getRowModel().rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={Math.max(columns.length, 1)}
                  className="h-32 text-center text-muted-foreground"
                >
                  {emptyState}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <DataTablePagination table={table} pageSizeOptions={pageSizeOptions} />
    </div>
  );
}

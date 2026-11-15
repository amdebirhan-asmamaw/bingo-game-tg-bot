import type {
  ColumnDef,
  ExpandedState,
  OnChangeFn,
  PaginationState,
  Row,
  RowData,
  SortingState,
} from "@tanstack/react-table";
import {
  columnFilteringFeature,
  createExpandedRowModel,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
} from "@tanstack/react-table";
import type { ReactNode } from "react";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TFeatures, TData extends RowData, TValue> {
    fixed?: boolean;
    className?: string;
  }
}

export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData,
  // TanStack Table v9 uses `any` for heterogeneous accessor value types.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any
>;

export type DataTableSearch = {
  columnId: string;
  placeholder?: string;
};

export type DataTableProps<TData extends RowData> = {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  emptyState?: ReactNode;
  getRowId?: (
    originalRow: TData,
    index: number,
    parent?: Row<DataTableFeatures, TData>,
  ) => string;
  initialPageSize?: number;
  isLoading?: boolean;
  manualPagination?: boolean;
  manualSorting?: boolean;
  onPaginationChange?: OnChangeFn<PaginationState>;
  onSortingChange?: OnChangeFn<SortingState>;
  pageCount?: number;
  rowCount?: number;
  pageSizeOptions?: readonly number[];
  pagination?: PaginationState;
  search?: DataTableSearch;
  sorting?: SortingState;
  toolbarActions?: ReactNode;
  expanded?: ExpandedState;
  onExpandedChange?: OnChangeFn<ExpandedState>;
  getRowCanExpand?: (row: Row<DataTableFeatures, TData>) => boolean;
  renderSubComponent?: (row: Row<DataTableFeatures, TData>) => ReactNode;
};

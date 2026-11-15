"use client";

import type { Column, RowData } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { DataTableFeatures } from "./data-table.types";

type DataTableColumnHeaderProps<TData extends RowData, TValue> = {
  className?: string;
  column: Column<DataTableFeatures, TData, TValue>;
  title: string;
};

export function DataTableColumnHeader<TData extends RowData, TValue>({
  className,
  column,
  title,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <span className={cn("whitespace-nowrap", className)}>{title}</span>;
  }

  const sorted = column.getIsSorted();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn("-ml-2", className)}
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      <span className="whitespace-nowrap">{title}</span>
      {sorted === "desc" ? (
        <ArrowDown aria-hidden="true" />
      ) : sorted === "asc" ? (
        <ArrowUp aria-hidden="true" />
      ) : (
        <ChevronsUpDown aria-hidden="true" />
      )}
      <span className="sr-only">Sort by {title}</span>
    </Button>
  );
}

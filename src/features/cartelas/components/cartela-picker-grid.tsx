"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { Eye, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import type { PickerCellState } from "../registration-rules";

export interface PickerItem {
  id: string;
  cartelaNumber: number;
  state: PickerCellState;
}

interface CartelaPickerGridProps {
  items: PickerItem[];
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  /** Hold a single card for preview, or recover an existing `RESERVED_ME` hold. */
  onHoldPreview: (item: PickerItem) => void;
  /** Hold all selected available cards for multi-card board preview. */
  onBulkHoldPreview?: (items: PickerItem[]) => void;
  isLoading?: boolean;
  disabled?: boolean;
}

const STATE_CLASS: Record<PickerCellState, string> = {
  available: "border-border bg-surface-raised text-foreground",
  mine: "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  taken: "border-transparent bg-surface-muted text-muted-foreground/60 line-through",
  held: "border-dashed border-border bg-surface-muted text-muted-foreground/70",
  heldByMe: "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/50",
};

const PickerCell = memo(function PickerCell({
  item,
  selected,
  disabled,
  onToggleSelect,
  onRecoverHold,
}: {
  item: PickerItem;
  selected: boolean;
  disabled: boolean;
  onToggleSelect: (id: string) => void;
  onRecoverHold: (item: PickerItem) => void;
}) {
  const isHeldByMe = item.state === "heldByMe";
  const selectable = item.state === "available" && !disabled;
  const interactive = selectable || selected || (isHeldByMe && !disabled);
  return (
    <button
      type="button"
      disabled={!interactive}
      aria-pressed={selected}
      onClick={() => {
        haptics.selection();
        if (isHeldByMe) onRecoverHold(item);
        else onToggleSelect(item.id);
      }}
      className={cn(
        "flex h-10 items-center justify-center rounded-xl border text-xs font-black tabular-nums transition active:scale-95",
        selected ? "border-amber-500 bg-amber-400 text-slate-950 shadow-sm ring-2 ring-amber-300/60" : STATE_CLASS[item.state],
      )}
    >
      {item.cartelaNumber}
    </button>
  );
});

/** Cartela number picker (mobile 8-column registration grid) with search and a legend. */
export function CartelaPickerGrid({
  items,
  selectedIds,
  onToggleSelect,
  onHoldPreview,
  onBulkHoldPreview,
  isLoading = false,
  disabled = false,
}: CartelaPickerGridProps) {
  const t = useTranslations("arena");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim());

  const visible = useMemo(
    () => (deferredQuery ? items.filter((i) => String(i.cartelaNumber).startsWith(deferredQuery)) : items),
    [items, deferredQuery],
  );
  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.id) && i.state === "available"),
    [items, selectedIds],
  );
  const singleSelected = selectedItems.length === 1 ? selectedItems[0] : undefined;

  if (isLoading) {
    return <div className="h-56 animate-pulse rounded-2xl border border-border bg-card" aria-busy="true" />;
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 text-xs font-black uppercase tracking-wider text-muted-foreground">
          {t("pickCartelas")}
        </h3>
        <label className="flex h-8 w-28 items-center gap-1.5 rounded-lg border border-border bg-surface-raised px-2">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <input
            inputMode="numeric"
            value={query}
            onChange={(e) => setQuery(e.target.value.replace(/\D/g, ""))}
            placeholder={t("searchNumber")}
            aria-label={t("searchNumber")}
            className="w-full bg-transparent text-xs font-bold outline-none placeholder:font-normal"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-muted-foreground">
        <Legend className="border border-border bg-surface-raised" label={t("legend.available")} />
        <Legend className="bg-amber-400" label={t("legend.selected")} />
        <Legend className="bg-amber-500/35 border border-amber-500" label="Held" />
        <Legend className="bg-emerald-500" label={t("legend.mine")} />
        <Legend className="bg-surface-muted" label={t("legend.taken")} />
      </div>

      {visible.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t("noCartelasMatch")}</p>
      ) : (
        <div className="grid max-h-72 grid-cols-6 gap-1.5 overflow-y-auto overscroll-contain pr-0.5 min-[400px]:grid-cols-8">
          {visible.map((item) => (
            <PickerCell
              key={item.id}
              item={item}
              selected={selectedIds.has(item.id)}
              disabled={disabled}
              onToggleSelect={onToggleSelect}
              onRecoverHold={onHoldPreview}
            />
          ))}
        </div>
      )}

      {singleSelected ? (
        <button
          type="button"
          onClick={() => onHoldPreview(singleSelected)}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/10 py-2.5 text-xs font-black text-amber-700 disabled:opacity-50 dark:text-amber-300"
        >
          <Eye className="h-4 w-4" />
          {t("holdAndPreview", { number: singleSelected.cartelaNumber })}
        </button>
      ) : selectedItems.length > 1 && onBulkHoldPreview ? (
        <button
          type="button"
          onClick={() => onBulkHoldPreview(selectedItems)}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/10 py-2.5 text-xs font-black text-amber-700 disabled:opacity-50 dark:text-amber-300"
        >
          <Eye className="h-4 w-4" />
          Hold & Preview {selectedItems.length} Cards
        </button>
      ) : null}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={cn("h-2.5 w-2.5 rounded-full", className)} />
      {label}
    </span>
  );
}

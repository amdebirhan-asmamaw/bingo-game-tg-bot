"use client";

import { memo, useDeferredValue, useMemo } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSecondsUntil } from "@/features/games/hooks/use-server-now";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import type { PickerCellState } from "../registration-rules";

export interface PickerItem {
  id: string;
  cartelaNumber: number;
  state: PickerCellState;
  expiresAt?: string;
}

export interface ChipLabels {
  yours: string;
  taken: string;
  reserved: string;
}

export interface ChipVisualSpec {
  primaryText: string;
  isTextStatus: boolean;
  interactive: boolean;
  showCheckBadge: boolean;
  showHoldTimer: boolean;
}

/** Pure chip visual state resolver matching mobile `CartelaNumberChip`. */
export function resolveChipVisual(
  item: PickerItem,
  selected: boolean,
  selectMode: boolean,
  disabled: boolean,
  labels: ChipLabels,
): ChipVisualSpec {
  if (item.state === "mine") {
    return {
      primaryText: labels.yours,
      isTextStatus: true,
      interactive: !selectMode,
      showCheckBadge: false,
      showHoldTimer: false,
    };
  }
  if (item.state === "taken") {
    return {
      primaryText: labels.taken,
      isTextStatus: true,
      interactive: false,
      showCheckBadge: false,
      showHoldTimer: false,
    };
  }
  if (item.state === "held") {
    return {
      primaryText: labels.reserved,
      isTextStatus: true,
      interactive: false,
      showCheckBadge: false,
      showHoldTimer: false,
    };
  }
  if (item.state === "heldByMe") {
    return {
      primaryText: String(item.cartelaNumber),
      isTextStatus: false,
      interactive: !disabled,
      showCheckBadge: false,
      showHoldTimer: Boolean(item.expiresAt),
    };
  }
  return {
    primaryText: String(item.cartelaNumber),
    isTextStatus: false,
    interactive: selected || (!disabled && item.state === "available"),
    showCheckBadge: selected,
    showHoldTimer: false,
  };
}

function HoldTimerBadge({ expiresAt }: { expiresAt: string }) {
  const seconds = useSecondsUntil(expiresAt);
  if (seconds <= 0) return null;
  return (
    <span className="pointer-events-none absolute -right-0.5 -top-1 rounded-full bg-[#F5C542] px-1 text-[8px] font-black leading-tight tabular-nums text-[#2B0A57] shadow-sm">
      {seconds}s
    </span>
  );
}

const PickerCell = memo(function PickerCell({
  item,
  selected,
  selectMode,
  disabled,
  labels,
  onSelectTap,
  onSinglePreviewTap,
  onOwnedTap,
}: {
  item: PickerItem;
  selected: boolean;
  selectMode: boolean;
  disabled: boolean;
  labels: ChipLabels;
  onSelectTap: (id: string) => void;
  onSinglePreviewTap: (item: PickerItem) => void;
  onOwnedTap?: (item: PickerItem) => void;
}) {
  const spec = resolveChipVisual(item, selected, selectMode, disabled, labels);

  const handleClick = () => {
    haptics.selection();
    if (item.state === "mine") {
      onOwnedTap?.(item);
      return;
    }
    if (item.state === "heldByMe") {
      onSinglePreviewTap(item);
      return;
    }
    if (selectMode) {
      onSelectTap(item.id);
    } else {
      onSinglePreviewTap(item);
    }
  };

  return (
    <button
      type="button"
      disabled={!spec.interactive}
      aria-pressed={selected}
      onClick={handleClick}
      className={cn(
        "relative flex aspect-[1.2/1] w-full items-center justify-center rounded-[10px] border px-0.5 transition active:scale-95",
        spec.isTextStatus ? "text-[9px] font-extrabold tracking-tight" : "text-[11px] font-black tabular-nums",
        selected
          ? "border-[#F5C542] bg-[#F5C542] text-[#2B0A57] shadow-sm ring-1 ring-[#F5C542]/70"
          : item.state === "available"
            ? "border-chip-available-border bg-chip-available text-white shadow-xs"
            : item.state === "mine"
              ? "border-emerald-500/55 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
              : item.state === "heldByMe"
                ? "border-[#F5C542] bg-amber-500/20 text-amber-800 dark:text-[#F5C542]"
                : "border-border/50 bg-surface-muted/85 text-muted-foreground/65",
      )}
    >
      <span className="truncate leading-none">{spec.primaryText}</span>

      {spec.showCheckBadge && (
        <span className="pointer-events-none absolute -right-0.5 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#2B0A57] text-[#F5C542] shadow-sm">
          <Check className="h-2.5 w-2.5 stroke-[3.5]" />
        </span>
      )}

      {spec.showHoldTimer && item.expiresAt && <HoldTimerBadge expiresAt={item.expiresAt} />}
    </button>
  );
});

interface CartelaPickerGridProps {
  items: PickerItem[];
  selectedIds: ReadonlySet<string>;
  selectMode?: boolean;
  searchQuery?: string;
  shuffledIds?: readonly string[] | null;
  onToggleSelect: (id: string) => void;
  onHoldPreview: (item: PickerItem) => void;
  onOwnedPreview?: (item: PickerItem) => void;
  isLoading?: boolean;
  disabled?: boolean;
}

/**
 * Unconditional 8-column registration grid matching mobile `RegistrationCartelaGrid`
 * (`crossAxisCount: 8, crossAxisSpacing: 4, mainAxisSpacing: 4, childAspectRatio: 1.2`).
 */
export function CartelaPickerGrid({
  items,
  selectedIds,
  selectMode = false,
  searchQuery = "",
  shuffledIds = null,
  onToggleSelect,
  onHoldPreview,
  onOwnedPreview,
  isLoading = false,
  disabled = false,
}: CartelaPickerGridProps) {
  const t = useTranslations("arena");
  const deferredQuery = useDeferredValue(searchQuery.trim());

  const labels = useMemo<ChipLabels>(
    () => ({
      yours: t("yoursShort"),
      taken: t("takenShort"),
      reserved: t("reservedShort"),
    }),
    [t],
  );

  const visible = useMemo(() => {
    if (deferredQuery) {
      return items
        .filter((i) => String(i.cartelaNumber).startsWith(deferredQuery))
        .sort((a, b) => a.cartelaNumber - b.cartelaNumber);
    }
    if (shuffledIds && shuffledIds.length > 0) {
      const byId = new Map(items.map((i) => [i.id, i]));
      const ordered: PickerItem[] = [];
      for (const id of shuffledIds) {
        const found = byId.get(id);
        if (found) {
          ordered.push(found);
          byId.delete(id);
        }
      }
      byId.forEach((rest) => ordered.push(rest));
      return ordered;
    }
    return items;
  }, [items, deferredQuery, shuffledIds]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-8 gap-1 rounded-2xl border border-border bg-card p-2" aria-busy="true">
        {Array.from({ length: 40 }, (_, idx) => (
          <div key={idx} className="aspect-[1.2/1] animate-pulse rounded-[10px] bg-surface-muted" />
        ))}
      </div>
    );
  }

  if (visible.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card py-8 text-center text-xs font-semibold text-muted-foreground">
        {t("noCartelasMatch")}
      </div>
    );
  }

  return (
    <div
      data-testid="registration-cartela-grid"
      className="grid max-h-[54dvh] grid-cols-8 gap-1 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-1.5 shadow-sm"
    >
      {visible.map((item) => (
        <PickerCell
          key={item.id}
          item={item}
          selected={selectedIds.has(item.id)}
          selectMode={selectMode}
          disabled={disabled}
          labels={labels}
          onSelectTap={onToggleSelect}
          onSinglePreviewTap={onHoldPreview}
          onOwnedTap={onOwnedPreview}
        />
      ))}
    </div>
  );
}

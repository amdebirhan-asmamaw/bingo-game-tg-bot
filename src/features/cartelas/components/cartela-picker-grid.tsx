"use client";

import { memo, useDeferredValue, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSecondsUntil } from "@/features/games/hooks/use-server-now";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { buildPickerBatch, PICKER_BATCH_SIZE, type PickerCellState } from "../registration-rules";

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
      interactive: true,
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

const LONG_PRESS_MS = 450;

const PickerCell = memo(function PickerCell({
  item,
  selected,
  selectMode,
  disabled,
  labels,
  onSelectTap,
  onSinglePreviewTap,
  onOwnedTap,
  onLongPress,
  dimmed = false,
}: {
  item: PickerItem;
  selected: boolean;
  selectMode: boolean;
  disabled: boolean;
  labels: ChipLabels;
  onSelectTap: (id: string) => void;
  onSinglePreviewTap: (item: PickerItem) => void;
  onOwnedTap?: (item: PickerItem) => void;
  /** Mobile: long-press an available card to start multi-select with it. */
  onLongPress?: (item: PickerItem) => void;
  dimmed?: boolean;
}) {
  const spec = resolveChipVisual(item, selected, selectMode, disabled, labels);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const cancelPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };
  const startPress = () => {
    longPressed.current = false;
    if (!onLongPress || selectMode || item.state !== "available" || disabled) return;
    cancelPress();
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      haptics.impact("medium");
      onLongPress(item);
    }, LONG_PRESS_MS);
  };

  const handleClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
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
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
      onPointerCancel={cancelPress}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "relative flex aspect-[1.2/1] w-full touch-manipulation select-none items-center justify-center rounded-[10px] border px-0.5 transition [-webkit-touch-callout:none] active:scale-95",
        dimmed && "opacity-40",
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
  onLongPressSelect?: (item: PickerItem) => void;
  /** Selection cap reached: unselected available cards are dimmed (tapping explains why). */
  capReached?: boolean;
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
  onLongPressSelect,
  capReached = false,
  isLoading = false,
  disabled = false,
}: CartelaPickerGridProps) {
  // A batch of 300 at a time; a reshuffle starts again from the first batch.
  const [batch, setBatch] = useState({ key: shuffledIds, count: PICKER_BATCH_SIZE });
  if (batch.key !== shuffledIds) setBatch({ key: shuffledIds, count: PICKER_BATCH_SIZE });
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

  const { visible, total, hasMore } = useMemo(
    () => buildPickerBatch(items, shuffledIds, deferredQuery, batch.count),
    [items, shuffledIds, deferredQuery, batch.count],
  );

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
    <div className="max-h-[54dvh] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-1.5 shadow-sm">
    <div data-testid="registration-cartela-grid" className="grid grid-cols-8 gap-1">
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
          onLongPress={onLongPressSelect}
          dimmed={capReached && selectMode && !selectedIds.has(item.id) && item.state === "available"}
        />
      ))}
    </div>
      {hasMore && (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setBatch((b) => ({ ...b, count: b.count + PICKER_BATCH_SIZE }));
          }}
          className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-xl border border-border bg-surface-raised py-2 text-[11px] font-black text-foreground active:scale-[0.98]"
        >
          <ChevronDown className="h-3.5 w-3.5" />
          {t("showMoreCartelas", { shown: visible.length, total })}
        </button>
      )}
    </div>
  );
}

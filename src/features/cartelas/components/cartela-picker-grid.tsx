"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, Loader2 } from "lucide-react";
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
    <span className="pointer-events-none absolute -right-0.5 -top-1 rounded-full bg-[#F5C542] px-1 text-[8px] font-black leading-tight tabular-nums text-[#2B0A57]">
      {seconds}s
    </span>
  );
}

const LONG_PRESS_MS = 450;
const COLUMNS = 8;
/** Row height before measuring (cell ~36px + 4px gap). */
const ESTIMATED_ROW_PX = 40;

interface PickerCellProps {
  // Primitive props only: socket/poll updates rebuild item objects, but a cell whose
  // own values didn't change skips re-rendering (with stable callbacks from the parent).
  id: string;
  cartelaNumber: number;
  state: PickerCellState;
  expiresAt?: string;
  selected: boolean;
  selectMode: boolean;
  disabled: boolean;
  dimmed: boolean;
  pending: boolean;
  labels: ChipLabels;
  onSelectTap: (id: string) => void;
  onSinglePreviewTap: (item: PickerItem) => void;
  onOwnedTap?: (item: PickerItem) => void;
  /** Mobile: long-press an available card to start multi-select with it. */
  onLongPress?: (item: PickerItem) => void;
}

const PickerCell = memo(function PickerCell({
  id,
  cartelaNumber,
  state,
  expiresAt,
  selected,
  selectMode,
  disabled,
  dimmed,
  pending,
  labels,
  onSelectTap,
  onSinglePreviewTap,
  onOwnedTap,
  onLongPress,
}: PickerCellProps) {
  const spec = resolveChipVisual({ id, cartelaNumber, state, expiresAt }, selected, selectMode, disabled, labels);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const cancelPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };
  const startPress = () => {
    longPressed.current = false;
    if (!onLongPress || selectMode || state !== "available" || disabled) return;
    cancelPress();
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      haptics.impact("medium");
      onLongPress({ id, cartelaNumber, state, expiresAt });
    }, LONG_PRESS_MS);
  };

  const handleClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    haptics.selection();
    const tapped: PickerItem = { id, cartelaNumber, state, expiresAt };
    if (state === "mine") {
      onOwnedTap?.(tapped);
      return;
    }
    if (state === "heldByMe") {
      onSinglePreviewTap(tapped);
      return;
    }
    if (selectMode) {
      onSelectTap(id);
    } else {
      onSinglePreviewTap(tapped);
    }
  };

  return (
    <button
      type="button"
      disabled={!spec.interactive || pending}
      aria-pressed={selected}
      aria-busy={pending || undefined}
      onClick={handleClick}
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
      onPointerCancel={cancelPress}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        // Many of these on screen: transform-only transition, no shadows/rings (cheap paint).
        "relative flex aspect-[1.2/1] w-full touch-manipulation select-none items-center justify-center rounded-[10px] border px-0.5 transition-transform [-webkit-touch-callout:none] active:scale-95",
        dimmed && "opacity-40",
        spec.isTextStatus ? "text-[9px] font-extrabold tracking-tight" : "text-[11px] font-black tabular-nums",
        selected
          ? "border-[#2B0A57]/40 bg-[#F5C542] text-[#2B0A57]"
          : state === "available"
            ? "border-chip-available-border bg-chip-available text-white"
            : state === "mine"
              ? "border-emerald-500/55 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
              : state === "heldByMe"
                ? "border-[#F5C542] bg-amber-500/20 text-amber-800 dark:text-[#F5C542]"
                : "border-border/50 bg-surface-muted/85 text-muted-foreground/65",
      )}
    >
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : (
        <span className="truncate leading-none">{spec.primaryText}</span>
      )}

      {spec.showCheckBadge && (
        <span className="pointer-events-none absolute -right-0.5 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#2B0A57] text-[#F5C542]">
          <Check className="h-2.5 w-2.5 stroke-[3.5]" />
        </span>
      )}

      {spec.showHoldTimer && expiresAt && <HoldTimerBadge expiresAt={expiresAt} />}
    </button>
  );
});

interface CartelaPickerGridProps {
  items: PickerItem[];
  selectedIds: ReadonlySet<string>;
  selectMode?: boolean;
  shuffledIds?: readonly string[] | null;
  searchQuery?: string;
  visibleCount?: number;
  shuffleStep?: number;
  onToggleSelect: (id: string) => void;
  onHoldPreview: (item: PickerItem) => void;
  onOwnedPreview?: (item: PickerItem) => void;
  onLongPressSelect?: (item: PickerItem) => void;
  /** Selection cap reached: unselected available cards are dimmed (tapping explains why). */
  capReached?: boolean;
  /** Card whose single hold request is in flight (shows a spinner). */
  pendingId?: string | null;
  isLoading?: boolean;
  disabled?: boolean;
}

/**
 * 8-column registration grid matching mobile `RegistrationCartelaGrid`
 * (`crossAxisCount: 8, crossAxisSpacing: 4, mainAxisSpacing: 4, childAspectRatio: 1.2`).
 * Shows up to `PICKER_BATCH_SIZE` (300) cartelas at a time; reshuffling swaps in other cards.
 */
export function CartelaPickerGrid({
  items,
  selectedIds,
  selectMode = false,
  shuffledIds = null,
  searchQuery = "",
  visibleCount = PICKER_BATCH_SIZE,
  shuffleStep = 0,
  onToggleSelect,
  onHoldPreview,
  onOwnedPreview,
  onLongPressSelect,
  capReached = false,
  pendingId = null,
  isLoading = false,
  disabled = false,
}: CartelaPickerGridProps) {
  const t = useTranslations("arena");

  const labels = useMemo<ChipLabels>(
    () => ({
      yours: t("yoursShort"),
      taken: t("takenShort"),
      reserved: t("reservedShort"),
    }),
    [t],
  );

  const { visible } = useMemo(
    () => buildPickerBatch(items, shuffledIds, searchQuery, visibleCount),
    [items, shuffledIds, searchQuery, visibleCount],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shuffleStep > 0 || searchQuery.length > 0) {
      scrollRef.current?.scrollTo({ top: 0 });
    }
  }, [shuffleStep, searchQuery]);
  // eslint-disable-next-line react-hooks/incompatible-library -- React Compiler is off; read directly each render
  const virtualizer = useVirtualizer({
    count: Math.ceil(visible.length / COLUMNS),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ESTIMATED_ROW_PX,
    overscan: 6,
    initialRect: { width: 360, height: 420 },
  });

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
      ref={scrollRef}
      className="max-h-[54dvh] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-1.5"
    >
      <div
        data-testid="registration-cartela-grid"
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((row) => {
          const rowItems = visible.slice(row.index * COLUMNS, row.index * COLUMNS + COLUMNS);
          return (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="absolute left-0 top-0 grid w-full grid-cols-8 gap-1 pb-1"
              style={{ transform: `translateY(${row.start}px)` }}
            >
              {rowItems.map((item) => {
                const selected = selectedIds.has(item.id);
                return (
                  <PickerCell
                    key={item.id}
                    id={item.id}
                    cartelaNumber={item.cartelaNumber}
                    state={item.state}
                    expiresAt={item.expiresAt}
                    selected={selected}
                    selectMode={selectMode}
                    disabled={disabled}
                    dimmed={capReached && selectMode && !selected && item.state === "available"}
                    pending={pendingId === item.id}
                    labels={labels}
                    onSelectTap={onToggleSelect}
                    onSinglePreviewTap={onHoldPreview}
                    onOwnedTap={onOwnedPreview}
                    onLongPress={onLongPressSelect}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

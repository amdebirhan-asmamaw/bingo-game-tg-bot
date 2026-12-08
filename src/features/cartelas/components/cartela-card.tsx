"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { BingoHeaderRow } from "@/components/game/bingo-board";
import { useSelectedDabber } from "@/lib/theme/use-selected-dabber";
import { cn } from "@/lib/utils";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "../cartela-evaluator";
import type { CartelaStatus } from "../cartelas.types";
import { DabberColorPopover } from "./dabber-color-popover";

const EMPTY: ReadonlySet<number> = new Set();

export interface CartelaBlockInfo {
  reasonText: string;
  ballLabel?: string | null;
}

interface CartelaCardProps {
  cartelaNumber: number;
  /** 5 columns × 5 rows. */
  matrix: number[][];
  markedIndices: ReadonlySet<number>;
  calledNumbersSet?: ReadonlySet<number>;
  onToggleMark?: (cellIndex: number) => void;
  isInteractive?: boolean;
  /** `"live"` fits 2-up side-by-side columns cleanly; `"preview"` is single-card studio/sheet size. */
  density?: "live" | "preview";
  patternCells?: ReadonlySet<number>;
  oneAwayCells?: ReadonlySet<number>;
  isReady?: boolean;
  isOneAway?: boolean;
  status?: CartelaStatus;
  lastCalledNumber?: number | null;
  /** Center/action slot in the header (e.g. `BingoClaimPill`). */
  headerAction?: ReactNode;
  /** Show compact dauber color dot picker on the right of the header. */
  showDabberPicker?: boolean;
  /** Compact `(i)` popover reason for blocked/failed cards (avoids stretching 2-col row height). */
  blockInfo?: CartelaBlockInfo | null;
  /** Optional vector overlay (e.g. `CartelaPatternOverlaySvg`) layered between cell fills and numbers. */
  overlay?: ReactNode;
  footer?: ReactNode;
}

export type CellVisual = "free" | "pattern" | "oneAway" | "last" | "marked" | "called" | "plain";

export function resolveCellVisual(
  index: number,
  num: number | null,
  props: {
    marked: ReadonlySet<number>;
    called: ReadonlySet<number>;
    pattern: ReadonlySet<number>;
    oneAway: ReadonlySet<number>;
    last: number | null | undefined;
  },
): CellVisual {
  if (index === FREE_CELL_INDEX) return "free";
  if (props.pattern.has(index)) return "pattern";
  if (props.oneAway.has(index)) return "oneAway";
  const isMarked = props.marked.has(index);
  if (isMarked && num !== null && num === props.last) return "last";
  if (isMarked) return "marked";
  if (num !== null && props.called.has(num)) return "called";
  return "plain";
}

const CELL_CLASS: Record<Exclude<CellVisual, "marked">, string> = {
  // ~2,500 cells on screen with 100 cards: borders only (no ring/box-shadow, no
  // per-cell pulse or transition) keep repaints cheap on every ball.
  free: "bg-[#16A34A] text-white border border-transparent",
  pattern: "bg-[#F5C542] text-[#2B0A57] border border-[#C99718] font-black",
  oneAway: "bg-rose-500/20 text-rose-600 border border-rose-500 dark:text-rose-300",
  last: "bg-sky-500 text-white border border-sky-700 font-black",
  called: "bg-live-cell text-live-cell-text border border-[#F5C542]/80",
  plain: "bg-live-cell text-live-cell-text border border-live-cell-border",
};

export function resolveCellClass(visual: Exclude<CellVisual, "marked">): string {
  return CELL_CLASS[visual];
}

function BlockReasonPopover({ info }: { info: CartelaBlockInfo }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          haptics.selection();
          setOpen((v) => !v);
        }}
        aria-label="Block reason"
        aria-expanded={open}
        className="flex h-5 w-5 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300 active:scale-95"
      >
        <Info className="h-3 w-3" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full z-30 mt-1 w-44 rounded-xl border border-rose-500/40 bg-popover p-2 text-[10px] font-semibold leading-snug text-rose-700 shadow-xl dark:text-rose-200 animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <p>{info.reasonText}</p>
          {info.ballLabel && <p className="mt-0.5 font-black tabular-nums">{info.ballLabel}</p>}
        </div>
      )}
    </div>
  );
}

/**
 * 5×5 Cartela board matching mobile `LiveCartelaCard` + `CartelaBoardWidget`.
 * In `density="live"`, fits two cards side-by-side cleanly on 360px+ viewports.
 */
export const CartelaCard = memo(function CartelaCard({
  cartelaNumber,
  matrix,
  markedIndices,
  calledNumbersSet = EMPTY,
  onToggleMark,
  isInteractive = true,
  density = "preview",
  patternCells = EMPTY,
  oneAwayCells = EMPTY,
  isReady = false,
  status = "REGISTERED",
  lastCalledNumber,
  headerAction,
  showDabberPicker = false,
  blockInfo = null,
  overlay,
  footer,
}: CartelaCardProps) {
  const t = useTranslations("arena");
  const dabber = useSelectedDabber();
  const cells = useMemo(() => flattenCartelaMatrix(matrix), [matrix]);
  const isBlocked = status === "BLOCKED";
  const isWinner = status === "WINNER";
  const isLive = density === "live";
  const interactive = isInteractive && !isBlocked && !isWinner && Boolean(onToggleMark);

  return (
    <div
      className={cn(
        "relative w-full border bg-live-card",
        isLive ? "rounded-xl p-1.5" : "max-w-[340px] rounded-2xl p-2 shadow-md",
        isWinner
          ? "border-emerald-500 ring-1 ring-emerald-500/35"
          : isBlocked
            ? "border-rose-500/65 opacity-95"
            : isReady
              ? "border-[#F5C542] ring-1 ring-[#F5C542]/45"
              : "border-live-card-border",
      )}
    >
      {/* Compact 3-slot header: #number | BINGO / Winner / Blocked | Dauber or (i) */}
      <div className={cn("flex items-center justify-between gap-1", isLive ? "mb-1 min-h-6" : "mb-1.5 min-h-7")}>
        <span
          className={cn(
            "shrink-0 rounded-md border border-amber-500/35 bg-amber-500/15 font-black tabular-nums text-amber-900 dark:text-[#F5C542]",
            isLive ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]",
          )}
        >
          #{cartelaNumber}
        </span>

        <div className="flex min-w-0 flex-1 items-center justify-center">
          {isBlocked ? (
            <span className="truncate rounded-full border border-rose-400/50 bg-rose-500/15 px-2 py-0.5 text-[9px] font-black uppercase text-rose-700 dark:text-rose-300">
              {t("blocked")}
            </span>
          ) : isWinner ? (
            <span className="truncate rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-black uppercase text-white">
              {t("winner")}
            </span>
          ) : (
            headerAction
          )}
        </div>

        {blockInfo ? (
          <BlockReasonPopover info={blockInfo} />
        ) : showDabberPicker ? (
          <DabberColorPopover />
        ) : (
          <span className={isLive ? "w-5 shrink-0" : "w-1 shrink-0"} aria-hidden />
        )}
      </div>

      {/* B-I-N-G-O colored letter strip */}
      <BingoHeaderRow size={isLive ? "md" : "lg"} className="mb-[3px]" letterClassName="rounded-[5px]" />

      {/* 5×5 square number grid */}
      <div className="relative">
        <div className="grid grid-cols-5 gap-[3px]">
          {cells.map((num, index) => {
            const visual = resolveCellVisual(index, num, {
              marked: markedIndices,
              called: calledNumbersSet,
              pattern: patternCells,
              oneAway: oneAwayCells,
              last: lastCalledNumber,
            });
            return (
              <button
                key={index}
                type="button"
                disabled={!interactive || visual === "free"}
                onClick={() => onToggleMark?.(index)}
                aria-pressed={visual !== "plain" && visual !== "called"}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-[6px] font-extrabold tabular-nums leading-none",
                  isLive ? "text-[12px]" : "text-[14px]",
                  interactive && visual !== "free" && "active:scale-95",
                  visual === "marked" ? cn(dabber.twBg, "border border-transparent text-white") : CELL_CLASS[visual],
                )}
              >
                <span className={cn("relative z-20", visual === "free" && (isLive ? "text-[8px]" : "text-[9px]"), visual === "free" && "font-black leading-none")}>
                  {visual === "free" ? (isLive ? "★" : t("free")) : num}
                </span>
              </button>
            );
          })}
        </div>
        {overlay}
      </div>

      {footer}
    </div>
  );
});

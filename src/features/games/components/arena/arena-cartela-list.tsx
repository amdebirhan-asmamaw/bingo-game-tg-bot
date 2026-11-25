"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Ban, X } from "lucide-react";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { ClaimButton } from "@/features/claims";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";
import type { CartelaPatternEvaluation } from "../../cartela-pattern-evaluator";
import type { BlockedCartelaInfo } from "../../live-state-engine";

export type SortMode = "smart" | "lines" | "manual";
const SORT_MODES: readonly SortMode[] = ["smart", "lines", "manual"];
export const SORT_STORAGE_KEY = "fb_cartela_sort_mode";
export const SORT_MAX_REMAINS_KEY = "fb_cartela_sort_max_remains";

function readSortMode(): SortMode {
  try {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(SORT_STORAGE_KEY) : null;
    return saved === "smart" || saved === "lines" || saved === "manual" ? saved : "smart";
  } catch {
    return "smart";
  }
}

function readMaxRemains(): number {
  try {
    const saved =
      typeof window !== "undefined" ? Number(window.localStorage.getItem(SORT_MAX_REMAINS_KEY)) : 4;
    return saved >= 1 && saved <= 4 ? saved : 4;
  } catch {
    return 4;
  }
}

export interface ArenaCartelaEntry {
  cartela: Cartela;
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
  authoritativeEval?: CartelaPatternEvaluation;
}

interface ArenaCartelaItemProps {
  sessionId?: string;
  cartela: Cartela;
  marks: readonly number[];
  calledOnCardKey: string;
  evalResult: CartelaPatternEvaluation;
  canClaimPhase: boolean;
  allowManualClaimOverride: boolean;
  blockedOverride?: BlockedCartelaInfo;
  showManualControls: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (cartelaId: string, dir: -1 | 1) => void;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
  onInspectBlocked: (info: BlockedCartelaInfo) => void;
}

const ArenaCartelaItem = memo(function ArenaCartelaItem({
  sessionId,
  cartela,
  marks,
  calledOnCardKey,
  evalResult,
  canClaimPhase,
  allowManualClaimOverride,
  blockedOverride,
  showManualControls,
  canMoveUp,
  canMoveDown,
  onMove,
  onToggleMark,
  onInspectBlocked,
}: ArenaCartelaItemProps) {
  const markedIndices = useMemo(() => new Set(marks), [marks]);
  const calledOnCard = useMemo(
    () => new Set(calledOnCardKey ? calledOnCardKey.split(",").map(Number) : []),
    [calledOnCardKey],
  );
  const winningCells = useMemo(
    () => new Set(evalResult.completedPatternCells),
    [evalResult.completedPatternCells],
  );
  const oneAwayCells = useMemo(
    () => new Set(evalResult.oneAwayCellIndices),
    [evalResult.oneAwayCellIndices],
  );

  const effectiveStatus = blockedOverride ? "BLOCKED" : cartela.status;
  const effectiveReason = blockedOverride?.reason ?? cartela.blockReason;
  const effectiveActiveBall =
    blockedOverride?.activeNumberWhenBlocked ?? cartela.activeNumberWhenBlocked;

  const handleToggle = useCallback(
    (cellIndex: number) => onToggleMark(cartela.id, cellIndex),
    [cartela.id, onToggleMark],
  );

  const showCardClaimButton =
    Boolean(sessionId) &&
    canClaimPhase &&
    effectiveStatus === "REGISTERED" &&
    (evalResult.isClaimReady || allowManualClaimOverride);

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      {showManualControls && (
        <div className="flex w-full max-w-[340px] items-center justify-end gap-1">
          <button
            type="button"
            disabled={!canMoveUp}
            onClick={() => onMove(cartela.id, -1)}
            className="rounded-lg border border-border bg-surface-raised p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
            aria-label="Move card up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            onClick={() => onMove(cartela.id, 1)}
            className="rounded-lg border border-border bg-surface-raised p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
            aria-label="Move card down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <CartelaCard
        cartelaNumber={cartela.cartelaNumber}
        matrix={cartela.matrix}
        markedIndices={markedIndices}
        calledNumbersSet={calledOnCard}
        onToggleMark={handleToggle}
        isClaimReady={evalResult.isClaimReady}
        isOneAway={evalResult.isOneAway}
        winningCellIndices={winningCells}
        oneAwayCellIndices={oneAwayCells}
        status={effectiveStatus}
        blockReason={effectiveReason}
        activeNumberWhenBlocked={effectiveActiveBall}
        onInspectBlocked={() =>
          onInspectBlocked({
            gameCartelaId: cartela.id,
            cartelaNumber: cartela.cartelaNumber,
            reason: effectiveReason,
            reasonCode: blockedOverride?.reasonCode,
            activeNumberWhenBlocked: effectiveActiveBall,
          })
        }
        footerSlot={
          showCardClaimButton && sessionId ? (
            <ClaimButton
              sessionId={sessionId}
              eligibleCartelaId={cartela.id}
              cartelaNumber={cartela.cartelaNumber}
              isEligible={evalResult.isClaimReady}
              allowManualOverride={allowManualClaimOverride}
              compact
            />
          ) : undefined
        }
      />
    </div>
  );
});

export function ArenaCartelaList({
  sessionId,
  entries,
  cellsById,
  calledNumbers,
  canClaimPhase = false,
  allowManualClaimOverride = false,
  blockedCartelas = {},
  onToggleMark,
}: {
  sessionId?: string;
  entries: ArenaCartelaEntry[];
  cellsById: ReadonlyMap<string, readonly (number | null)[]>;
  calledNumbers: ReadonlySet<number>;
  canClaimPhase?: boolean;
  allowManualClaimOverride?: boolean;
  blockedCartelas?: Record<string, BlockedCartelaInfo>;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
}) {
  // SSR-safe defaults; hydrate saved sort mode & threshold in useEffect
  const [sortMode, setSortMode] = useState<SortMode>("smart");
  const [maxRemains, setMaxRemains] = useState<number>(4);
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  const [inspectedBlocked, setInspectedBlocked] = useState<BlockedCartelaInfo | null>(null);

  useEffect(() => {
    setSortMode(readSortMode());
    setMaxRemains(readMaxRemains());
  }, []);

  const handleMove = useCallback(
    (cartelaId: string, dir: -1 | 1) => {
      haptics.selection();
      setManualOrder((prev) => {
        const base =
          prev.length > 0
            ? [
                ...prev.filter((id) => entries.some((e) => e.cartela.id === id)),
                ...entries.map((e) => e.cartela.id).filter((id) => !prev.includes(id)),
              ]
            : entries.map((e) => e.cartela.id);
        const idx = base.indexOf(cartelaId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= base.length) return base;
        const copy = [...base];
        [copy[idx], copy[target]] = [copy[target], copy[idx]];
        return copy;
      });
    },
    [entries],
  );

  const sorted = useMemo(() => {
    const list = [...entries];
    if (sortMode === "smart") {
      list.sort((a, b) => {
        const aQualifies = a.evalResult.missingCellCount <= maxRemains ? 1 : 0;
        const bQualifies = b.evalResult.missingCellCount <= maxRemains ? 1 : 0;
        if (aQualifies !== bQualifies) return bQualifies - aQualifies;
        return b.evalResult.sortScore - a.evalResult.sortScore;
      });
    } else if (sortMode === "lines") {
      list.sort(
        (a, b) => b.evalResult.completedClassicLineCount - a.evalResult.completedClassicLineCount,
      );
    } else if (sortMode === "manual" && manualOrder.length > 0) {
      const rank = new Map(manualOrder.map((id, i) => [id, i]));
      list.sort((a, b) => (rank.get(a.cartela.id) ?? 999) - (rank.get(b.cartela.id) ?? 999));
    }
    return list;
  }, [entries, sortMode, maxRemains, manualOrder]);

  const handleToggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => {
      haptics.selection();
      void soundEffects.playSound("card_dab");
      onToggleMark(cartelaId, cellIndex);
    },
    [onToggleMark],
  );

  if (entries.length === 0) return null;

  return (
    <div className="pt-1">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
          My Live Cartelas ({entries.length})
        </h3>
        {entries.length > 1 && (
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
            {SORT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSortMode(mode);
                  try {
                    window.localStorage.setItem(SORT_STORAGE_KEY, mode);
                  } catch {
                    // ignore
                  }
                }}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                  sortMode === mode
                    ? "bg-purple-600 font-black text-white dark:bg-amber-500 dark:text-slate-950"
                    : "text-muted-foreground"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3.5">
        {sorted.map(({ cartela, marks, evalResult }, idx) => {
          const cells = cellsById.get(cartela.id) ?? [];
          const calledOnCardKey = cells
            .filter((n): n is number => n !== null && calledNumbers.has(n))
            .join(",");
          return (
            <ArenaCartelaItem
              key={cartela.id}
              sessionId={sessionId}
              cartela={cartela}
              marks={marks}
              calledOnCardKey={calledOnCardKey}
              evalResult={evalResult}
              canClaimPhase={canClaimPhase}
              allowManualClaimOverride={allowManualClaimOverride}
              blockedOverride={blockedCartelas[cartela.id]}
              showManualControls={sortMode === "manual" && sorted.length > 1}
              canMoveUp={idx > 0}
              canMoveDown={idx < sorted.length - 1}
              onMove={handleMove}
              onToggleMark={handleToggleMark}
              onInspectBlocked={setInspectedBlocked}
            />
          );
        })}
      </div>

      {/* Blocked Cartela Reason Dialog */}
      {inspectedBlocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-rose-500/40 bg-card p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-500">
                <Ban className="h-5 w-5" />
                <h3 className="text-sm font-black">
                  Cartela #{inspectedBlocked.cartelaNumber ?? ""} Blocked
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedBlocked(null)}
                className="rounded-full bg-surface-raised p-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {inspectedBlocked.reason ||
                "This cartela was blocked after an invalid Bingo claim and cannot claim again in this round."}
            </p>
            {inspectedBlocked.activeNumberWhenBlocked != null && (
              <p className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-[11px] font-bold text-foreground">
                Active ball when blocked: #{inspectedBlocked.activeNumberWhenBlocked}
              </p>
            )}
            <button
              type="button"
              onClick={() => setInspectedBlocked(null)}
              className="w-full rounded-2xl bg-purple-700 py-2.5 text-xs font-black text-white dark:bg-amber-500 dark:text-slate-950"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

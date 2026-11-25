"use client";

import React from "react";
import { Loader2, Search, Shuffle } from "lucide-react";
import { haptics } from "@/lib/telegram/haptics";

export interface AvailableCartelaItem {
  id: string;
  cartelaNumber: number;
  matrix?: number[][];
  isHeld?: boolean;
  isOwned?: boolean;
}

interface CartelaPickerGridProps {
  cartelas: AvailableCartelaItem[];
  totalCount?: number;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onPreview?: (item: AvailableCartelaItem) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onShuffle?: () => void;
  hasMore?: boolean;
  isFetchingMore?: boolean;
  onLoadMore?: () => void;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

export function CartelaPickerGrid({
  cartelas,
  totalCount,
  selectedIds,
  onToggleSelect,
  onPreview,
  searchQuery = "",
  onSearchChange,
  onShuffle,
  hasMore = false,
  isFetchingMore = false,
  onLoadMore,
  isLoading = false,
  isError = false,
  onRetry,
}: CartelaPickerGridProps) {
  return (
    <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          🎯 Pick Cartela Numbers ({totalCount ?? cartelas.length})
        </h3>
        {onShuffle && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onShuffle();
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface-raised px-2.5 py-1 text-[10px] font-bold text-foreground hover:border-amber-500/40"
          >
            <Shuffle className="h-3 w-3 text-amber-500" />
            <span>Shuffle</span>
          </button>
        )}
      </div>

      {/* Prefix Search Input */}
      {onSearchChange && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            inputMode="numeric"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="Search cartela number (e.g. 42)..."
            className="w-full rounded-xl border border-border bg-surface-raised py-2 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-amber-500 focus:outline-none"
          />
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-3 text-[10px] font-semibold text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-surface-raised border border-border" />
          Available
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Selected
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Registered
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-muted-foreground opacity-60" />
          Taken / Held
        </span>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">
          Loading available cartelas...
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-center space-y-2">
          <p className="text-xs font-bold text-rose-500">Could not load cartela catalog.</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-xl border border-border bg-card px-3 py-1.5 text-[11px] font-bold text-foreground"
            >
              Try Again
            </button>
          )}
        </div>
      ) : cartelas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-6 text-center text-xs text-muted-foreground">
          {searchQuery ? `No cartelas match #${searchQuery}.` : "No cartelas available yet."}
        </div>
      ) : (
        <>
          {/* Numbers Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-8 gap-2 pt-1 max-h-64 overflow-y-auto pr-1">
            {cartelas.map((c) => {
              const isSelected = selectedIds.has(c.id);
              const isOwned = Boolean(c.isOwned);
              const isHeld = Boolean(c.isHeld && !isOwned && !isSelected);

              return (
                <div
                  key={c.id}
                  className={`relative flex items-center justify-between rounded-2xl border p-1 transition active:scale-95 ${
                    isOwned
                      ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : isSelected
                        ? "border-amber-500 bg-amber-500 text-slate-950 font-black shadow-md ring-2 ring-amber-400/40"
                        : isHeld
                          ? "border-border bg-surface-raised opacity-40 cursor-not-allowed text-muted-foreground"
                          : "border-border bg-surface-raised hover:border-amber-500/40 text-foreground"
                  }`}
                >
                  <button
                    type="button"
                    disabled={isOwned || isHeld}
                    onClick={() => {
                      haptics.selection();
                      onToggleSelect(c.id);
                    }}
                    className="flex-1 text-center py-1"
                  >
                    <span className="text-xs font-black tabular-nums">#{c.cartelaNumber}</span>
                    {isOwned && <span className="block text-[8px] font-bold">MINE</span>}
                  </button>

                  {onPreview && !isHeld && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        haptics.selection();
                        onPreview(c);
                      }}
                      className="px-1 text-[11px] opacity-65 hover:opacity-100"
                      title="Preview numbers"
                      aria-label={`Preview cartela ${c.cartelaNumber}`}
                    >
                      👁️
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {hasMore && onLoadMore && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onLoadMore();
              }}
              disabled={isFetchingMore}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-raised py-2 text-xs font-bold text-foreground hover:border-amber-500/40 disabled:opacity-50"
            >
              {isFetchingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isFetchingMore ? "Loading more..." : "Load More Cartelas"}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

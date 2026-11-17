"use client";

import React, { useState } from "react";
import { haptics } from "@/lib/telegram/haptics";
import { CartelaPreviewModal } from "./cartela-preview-modal";

export interface AvailableCartelaItem {
  id: string;
  cartelaNumber: number;
  matrix?: number[][];
  isHeld?: boolean;
  isOwned?: boolean;
}

interface CartelaPickerGridProps {
  cartelas: AvailableCartelaItem[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  isLoading?: boolean;
}

export function CartelaPickerGrid({
  cartelas,
  selectedIds,
  onToggleSelect,
  isLoading = false,
}: CartelaPickerGridProps) {
  const [previewCartela, setPreviewCartela] = useState<AvailableCartelaItem | null>(null);

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
        Loading available cartelas...
      </div>
    );
  }

  if (cartelas.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
        No cartelas generated for this session yet.
      </div>
    );
  }

  return (
    <>
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            🎯 Pick Cartela Numbers ({cartelas.length})
          </h3>
          <span className="text-[10px] text-muted-foreground">
            Tap to select • Tap 👁️ to preview
          </span>
        </div>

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
            Held
          </span>
        </div>

        {/* Numbers Grid */}
        <div className="grid grid-cols-5 sm:grid-cols-8 gap-2 pt-1 max-h-64 overflow-y-auto pr-1">
          {cartelas.map((c) => {
            const isSelected = selectedIds.has(c.id);
            const isOwned = Boolean(c.isOwned);
            const isHeld = Boolean(c.isHeld && !isOwned && !isSelected);

            return (
              <div
                key={c.id}
                className={`relative flex items-center justify-between rounded-2xl border p-1.5 transition active:scale-95 ${
                  isOwned
                    ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : isSelected
                    ? "border-amber-500 bg-amber-500 text-slate-950 font-black shadow-md ring-2 ring-amber-400/40"
                    : isHeld
                    ? "border-border bg-surface-raised opacity-40 cursor-not-allowed text-muted-foreground"
                    : "border-border bg-surface-raised hover:border-amber-500/40 text-foreground"
                }`}
              >
                {/* Select Button */}
                <button
                  type="button"
                  disabled={isOwned || isHeld}
                  onClick={() => {
                    haptics.selection();
                    onToggleSelect(c.id);
                  }}
                  className="flex-1 text-center py-1"
                >
                  <span className="text-xs font-black">#{c.cartelaNumber}</span>
                  {isOwned && <span className="block text-[8px] font-bold">MINE</span>}
                </button>

                {/* Preview Trigger */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    haptics.selection();
                    setPreviewCartela(c);
                  }}
                  className="px-1 text-[11px] opacity-60 hover:opacity-100"
                  title="Preview numbers"
                >
                  👁️
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cartela Preview Modal */}
      <CartelaPreviewModal
        isOpen={Boolean(previewCartela)}
        onClose={() => setPreviewCartela(null)}
        cartelaNumber={previewCartela?.cartelaNumber || null}
        matrix={previewCartela?.matrix || null}
        isSelected={previewCartela ? selectedIds.has(previewCartela.id) : false}
        onConfirmSelect={() => {
          if (previewCartela) {
            onToggleSelect(previewCartela.id);
          }
        }}
      />
    </>
  );
}

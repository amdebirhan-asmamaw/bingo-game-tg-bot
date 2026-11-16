"use client";

import React from "react";
import { haptics } from "@/lib/telegram/haptics";

export interface GridCartelaItem {
  id: string;
  cartelaNumber: number;
  isAvailable: boolean;
  isOwnedByMe: boolean;
  isTakenByOther: boolean;
}

interface CartelaGridPickerProps {
  cartelas: GridCartelaItem[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectRandom: (count: number) => void;
  onClearSelection: () => void;
  onPreviewCartela?: (cartela: GridCartelaItem) => void;
}

export function CartelaGridPicker({
  cartelas,
  selectedIds,
  onToggleSelect,
  onSelectRandom,
  onClearSelection,
}: CartelaGridPickerProps) {
  const selectedSet = new Set(selectedIds);

  return (
    <div className="space-y-3">
      {/* Quick Bulk Selection Chips */}
      <div className="flex items-center justify-between gap-1.5 overflow-x-auto pb-1 text-xs">
        <div className="flex items-center gap-1.5">
          {[1, 2, 5].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => {
                haptics.selection();
                onSelectRandom(count);
              }}
              className="rounded-xl border border-slate-700/80 bg-slate-800/80 px-2.5 py-1 font-bold text-slate-200 transition hover:border-blue-500 hover:text-white active:scale-95"
            >
              +{count} Random
            </button>
          ))}
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onClearSelection();
            }}
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-bold text-rose-400 hover:bg-rose-500/20"
          >
            Clear ({selectedIds.length})
          </button>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-around rounded-xl border border-slate-800 bg-slate-900/60 p-2 text-[10px] font-bold text-slate-400">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Available
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-blue-500" />
          Selected
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-indigo-500" />
          My Card
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-slate-600" />
          Taken
        </span>
      </div>

      {/* 1-60 Matrix Grid */}
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
        {cartelas.map((c) => {
          const isSelected = selectedSet.has(c.id);

          if (c.isOwnedByMe) {
            return (
              <div
                key={c.id}
                className="flex h-14 flex-col items-center justify-center rounded-xl border-2 border-indigo-500 bg-indigo-950/40 text-center shadow-md shadow-indigo-500/20"
              >
                <span className="text-sm font-black text-indigo-200">#{c.cartelaNumber}</span>
                <span className="text-[8px] font-bold text-indigo-400 uppercase">Mine</span>
              </div>
            );
          }

          if (c.isTakenByOther) {
            return (
              <div
                key={c.id}
                className="flex h-14 flex-col items-center justify-center rounded-xl border border-slate-800/80 bg-slate-900/40 text-center opacity-40 cursor-not-allowed"
              >
                <span className="text-sm font-bold text-slate-500">#{c.cartelaNumber}</span>
                <span className="text-[8px] text-slate-600">🔒 Taken</span>
              </div>
            );
          }

          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                haptics.selection();
                onToggleSelect(c.id);
              }}
              className={`flex h-14 flex-col items-center justify-center rounded-xl border-2 p-1 text-center transition-all active:scale-95 ${
                isSelected
                  ? "border-blue-500 bg-blue-600/30 text-white ring-2 ring-blue-500/40 shadow-lg shadow-blue-500/20 scale-102"
                  : "border-slate-800 bg-slate-900/80 text-slate-200 hover:border-emerald-500/60 hover:bg-slate-800/60"
              }`}
            >
              <span className={`text-base font-black ${isSelected ? "text-blue-300" : "text-white"}`}>
                #{c.cartelaNumber}
              </span>
              <span className={`text-[8px] font-bold ${isSelected ? "text-blue-400" : "text-emerald-400"}`}>
                {isSelected ? "✓ SELECTED" : "SELECT"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { CartelaCard } from "./cartela-card";

interface CartelaPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  cartelaNumber: number | null;
  matrix: number[][] | null;
  onConfirmSelect?: () => void;
  isSelected?: boolean;
}

export function CartelaPreviewModal({
  isOpen,
  onClose,
  cartelaNumber,
  matrix,
  onConfirmSelect,
  isSelected = false,
}: CartelaPreviewModalProps) {
  if (!isOpen || !cartelaNumber || !matrix) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in-0">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-4 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-2.5">
          <div>
            <h3 className="text-sm font-black text-foreground">
              Cartela #{cartelaNumber} Preview
            </h3>
            <p className="text-[10px] text-muted-foreground">
              Inspect numbers before registering
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-raised text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="flex justify-center">
          <CartelaCard
            cartelaNumber={cartelaNumber}
            matrix={matrix}
            markedIndices={new Set()}
            isInteractive={false}
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-muted-foreground hover:bg-surface-raised"
          >
            Close
          </button>
          {onConfirmSelect && (
            <button
              type="button"
              onClick={() => {
                onConfirmSelect();
                onClose();
              }}
              className={`flex-1 rounded-2xl py-2.5 text-xs font-black shadow-md transition active:scale-95 ${
                isSelected
                  ? "bg-rose-600 text-white hover:bg-rose-500"
                  : "bg-amber-500 text-slate-950 hover:bg-amber-400"
              }`}
            >
              {isSelected ? "Deselect Card" : "Select This Card"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { CartelaCard } from "./cartela-card";

interface CartelaPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  cartelaNumber: number | null;
  matrix: number[][] | null;
  isLoading?: boolean;
  error?: string | null;
  onConfirmSelect?: () => void;
  isSelected?: boolean;
}

export function CartelaPreviewModal({
  isOpen,
  onClose,
  cartelaNumber,
  matrix,
  isLoading = false,
  error = null,
  onConfirmSelect,
  isSelected = false,
}: CartelaPreviewModalProps) {
  if (!isOpen || !cartelaNumber) return null;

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
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="flex min-h-[240px] items-center justify-center">
          {isLoading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
              <span>Loading board numbers...</span>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-center text-xs font-semibold text-rose-500">
              {error}
            </div>
          ) : matrix ? (
            <CartelaCard
              cartelaNumber={cartelaNumber}
              matrix={matrix}
              markedIndices={new Set()}
              isInteractive={false}
            />
          ) : null}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            Close
          </button>
          {onConfirmSelect && !error && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                onConfirmSelect();
                onClose();
              }}
              className={`flex-1 rounded-2xl py-2.5 text-xs font-black shadow-md transition active:scale-95 disabled:opacity-50 ${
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

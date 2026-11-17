"use client";

import React from "react";

interface CallerBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  calledNumbersSet: Set<number>;
}

const RANGES = [
  { letter: "B", start: 1, end: 15, color: "bg-[#2196F3]" },
  { letter: "I", start: 16, end: 30, color: "bg-[#E53935]" },
  { letter: "N", start: 31, end: 45, color: "bg-[#43A047]" },
  { letter: "G", start: 46, end: 60, color: "bg-[#8E24AA]" },
  { letter: "O", start: 61, end: 75, color: "bg-[#FB8C00]" },
];

export function CallerBoardModal({
  isOpen,
  onClose,
  calledNumbersSet,
}: CallerBoardModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-black text-foreground">Caller Board</h3>
            <p className="text-xs text-muted-foreground">
              {calledNumbersSet.size} of 75 numbers called
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised border border-border text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {RANGES.map((r) => {
            const numbers = Array.from(
              { length: r.end - r.start + 1 },
              (_, i) => r.start + i,
            );

            return (
              <div key={r.letter} className="flex items-center gap-2">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-black text-white ${r.color}`}
                >
                  {r.letter}
                </div>
                <div className="grid flex-1 grid-cols-5 sm:grid-cols-8 gap-1.5">
                  {numbers.map((n) => {
                    const isCalled = calledNumbersSet.has(n);
                    return (
                      <div
                        key={n}
                        className={`flex h-7 items-center justify-center rounded-lg text-xs font-bold transition-all ${
                          isCalled
                            ? "bg-amber-500 text-slate-950 font-black shadow-sm shadow-amber-500/30 scale-105"
                            : "bg-surface-raised text-muted-foreground border border-border/40"
                        }`}
                      >
                        {n}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

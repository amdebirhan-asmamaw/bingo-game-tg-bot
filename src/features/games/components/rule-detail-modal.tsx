"use client";

import React from "react";
import { X } from "lucide-react";
import { useLocale } from "next-intl";
import { FREE_CELL_INDEX } from "@/features/cartelas";
import {
  GAME_RULE_CATALOG,
  getLocalizedRuleName,
  normalizeRuleKey,
} from "../patterns/game-rule-catalog";

interface GameRuleDetailModalProps {
  isOpen: boolean;
  ruleKey: string;
  fallbackName?: string | null;
  onClose: () => void;
}

export function GameRuleDetailModal({
  isOpen,
  ruleKey,
  fallbackName,
  onClose,
}: GameRuleDetailModalProps) {
  const locale = useLocale();
  if (!isOpen) return null;

  const normalizedKey = normalizeRuleKey(ruleKey);
  const spec = GAME_RULE_CATALOG.find((entry) => entry.key === normalizedKey);
  const title = getLocalizedRuleName(ruleKey, locale, fallbackName);
  const previewSamples = spec?.samples.slice(0, 4) ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in-0">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">
              Active Winning Pattern
            </p>
            <h3 className="text-base font-black text-foreground">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {previewSamples.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            {previewSamples.map((sample, idx) => {
              const highlight = new Set(sample.cells);
              return (
                <div
                  key={`${sample.label}-${idx}`}
                  className="rounded-2xl border border-border bg-surface-raised p-2.5 space-y-1.5"
                >
                  <p className="truncate text-center text-[10px] font-bold text-muted-foreground">
                    {sample.label}
                  </p>
                  <div className="grid grid-cols-5 gap-1">
                    {Array.from({ length: 25 }, (_, cellIdx) => {
                      const isFree = cellIdx === FREE_CELL_INDEX;
                      const isTarget = highlight.has(cellIdx);
                      return (
                        <div
                          key={cellIdx}
                          className={`flex aspect-square items-center justify-center rounded text-[9px] font-black ${
                            isTarget
                              ? "bg-amber-400 text-slate-950"
                              : isFree
                                ? "bg-amber-500/20 text-amber-500"
                                : "bg-card text-muted-foreground/50"
                          }`}
                        >
                          {isFree ? "★" : ""}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Match the required winning pattern ({title}) to claim Bingo.
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-purple-700 py-2.5 text-xs font-black text-white dark:bg-amber-500 dark:text-slate-950"
        >
          Got It
        </button>
      </div>
    </div>
  );
}

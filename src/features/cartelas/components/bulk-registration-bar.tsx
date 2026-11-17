"use client";

import React from "react";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

interface BulkRegistrationBarProps {
  entryFee: number;
  userBalance: number;
  selectedCount: number;
  maxCartelas?: number;
  onQuickPick: (count: number) => void;
  onFilterPick: (type: "odds" | "evens" | "random" | "clear") => void;
  onRegister: () => void;
  isRegistering: boolean;
}

export function BulkRegistrationBar({
  entryFee,
  userBalance,
  selectedCount,
  maxCartelas = 10,
  onQuickPick,
  onFilterPick,
  onRegister,
  isRegistering,
}: BulkRegistrationBarProps) {
  const totalCost = selectedCount * entryFee;
  const hasInsufficientBalance = userBalance < totalCost;

  return (
    <div className="space-y-3 rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
      {/* Quick Pick buttons */}
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Quick Pick:
        </span>
        <div className="flex items-center gap-1.5 flex-wrap justify-end">
          {[1, 2, 5].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => {
                haptics.selection();
                onQuickPick(count);
              }}
              className="rounded-xl border border-border bg-surface-raised px-2.5 py-1 text-xs font-bold text-foreground hover:border-amber-500/40 active:scale-95"
            >
              +{count}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onFilterPick("random");
            }}
            className="rounded-xl border border-border bg-surface-raised px-2 py-1 text-xs font-bold text-foreground hover:border-amber-500/40 active:scale-95"
          >
            🎲 Random
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onFilterPick("clear");
            }}
            disabled={selectedCount === 0}
            className="rounded-xl border border-border bg-surface-raised px-2 py-1 text-xs font-bold text-muted-foreground hover:text-rose-500 active:scale-95 disabled:opacity-40"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between border-t border-border pt-2.5">
        <div>
          <p className="text-xs font-bold text-foreground">
            {selectedCount} Card{selectedCount === 1 ? "" : "s"} Selected
            <span className="text-[10px] font-normal text-muted-foreground ml-1">
              (Max: {maxCartelas})
            </span>
          </p>
          <p className="text-[10px] text-muted-foreground">
            Total Price: <strong className="text-amber-500 font-bold">{totalCost.toLocaleString()} ETB</strong>
            {" • "}Balance: <strong>{userBalance.toLocaleString()} ETB</strong>
          </p>
        </div>

        {hasInsufficientBalance ? (
          <Link
            href="/wallet/deposit"
            className="rounded-2xl bg-rose-600 px-3.5 py-2 text-xs font-black text-white shadow-md active:scale-95"
          >
            Deposit ETB
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              haptics.notification("success");
              onRegister();
            }}
            disabled={selectedCount === 0 || isRegistering}
            className="rounded-2xl bg-gradient-to-r from-purple-700 to-amber-500 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-amber-500/20 hover:opacity-95 active:scale-95 disabled:opacity-40"
          >
            {isRegistering ? "Registering..." : `Register (${totalCost} ETB)`}
          </button>
        )}
      </div>
    </div>
  );
}

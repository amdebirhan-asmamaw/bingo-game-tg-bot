"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";
import type { WithdrawalRecord } from "../../wallet.types";
import { PROVIDER_LABELS, isPaymentProvider } from "../../wallet.types";

type Tab = "all" | "pending" | "completed" | "rejected";

const COMPLETED = new Set(["PAID", "APPROVED"]);
const REJECTED = new Set(["REJECTED", "FAILED", "REFUNDED"]);

function tabOf(status: string): Exclude<Tab, "all"> {
  if (COMPLETED.has(status)) return "completed";
  if (REJECTED.has(status)) return "rejected";
  return "pending";
}

const STATUS_KEYS: Record<string, string> = {
  PENDING: "withdrawStatusPendingReview",
  APPROVED: "withdrawStatusApproved",
  PAID: "withdrawStatusApproved",
  REJECTED: "withdrawStatusRejected",
  FAILED: "withdrawStatusFailed",
  REFUNDED: "withdrawStatusRefunded",
};

const STATUS_TONES: Record<Exclude<Tab, "all">, string> = {
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  completed: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  rejected: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

const EMPTY_KEYS: Record<Tab, string> = {
  all: "withdrawHistoryEmptyMessage",
  pending: "withdrawPendingEmpty",
  completed: "withdrawCompletedEmpty",
  rejected: "withdrawRejectedEmpty",
};

export function WithdrawalStatusPill({ status }: { status: string }) {
  const t = useTranslations("walletFlow");
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-black",
        STATUS_TONES[tabOf(status)],
      )}
    >
      {STATUS_KEYS[status] ? t(STATUS_KEYS[status]) : status}
    </span>
  );
}

export function WithdrawRequestsTable({
  items,
  showProvider = false,
}: {
  items: WithdrawalRecord[];
  showProvider?: boolean;
}) {
  const t = useTranslations("walletFlow");
  const pendingCount = useMemo(() => items.filter((w) => tabOf(w.status) === "pending").length, [items]);
  const [tab, setTab] = useState<Tab | null>(null);
  // Opens on Pending when anything is pending (until the user picks a tab).
  const activeTab: Tab = tab ?? (pendingCount > 0 ? "pending" : "all");
  const rows = activeTab === "all" ? items : items.filter((w) => tabOf(w.status) === activeTab);

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: "all", label: t("withdrawTabAll") },
    { key: "pending", label: t("withdrawTabPending") },
    { key: "completed", label: t("withdrawTabCompleted") },
    { key: "rejected", label: t("withdrawTabRejected") },
  ];

  return (
    <div className="space-y-3">
      <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-surface-raised p-1">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => {
              haptics.selection();
              setTab(key);
            }}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 py-1.5 text-[11px] font-black transition",
              activeTab === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
            )}
          >
            {label}
            {key === "pending" && pendingCount > 0 ? (
              <span className="rounded-full bg-amber-500 px-1.5 text-[9px] text-slate-950">{pendingCount}</span>
            ) : null}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">{t(EMPTY_KEYS[activeTab])}</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {rows.map((w) => {
            const destination = w.receiverPhone || w.receiverAccount;
            const isRejectedRow = REJECTED.has(w.status);
            return (
              <li key={w.id} className="flex items-center justify-between gap-3 bg-card px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-black tabular-nums text-foreground">
                    {formatEtb(Number(w.amount))}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                    {new Date(w.createdAt).toLocaleString()}
                    {showProvider
                      ? ` · ${isPaymentProvider(w.provider) ? PROVIDER_LABELS[w.provider] : w.provider}`
                      : ""}
                  </p>
                  {destination ? (
                    <p className="truncate font-mono text-[10px] text-muted-foreground tabular-nums">
                      {destination}
                      {w.payoutRef ? ` · ${w.payoutRef}` : ""}
                    </p>
                  ) : w.payoutRef ? (
                    <p className="truncate font-mono text-[10px] text-muted-foreground">
                      {w.payoutRef}
                    </p>
                  ) : null}
                  {w.adminNote ? (
                    <p
                      className={cn(
                        "mt-0.5 truncate text-[10px]",
                        isRejectedRow ? "text-rose-500" : "text-muted-foreground",
                      )}
                    >
                      {w.adminNote}
                    </p>
                  ) : null}
                </div>
                <WithdrawalStatusPill status={w.status} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

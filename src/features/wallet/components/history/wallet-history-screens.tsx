"use client";

import { useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import type { PaginationMeta } from "@/types/pagination.types";
import { useMyDepositsQuery, useMyWithdrawalsQuery, useTransactionsQuery } from "../../wallet.queries";
import { PROVIDER_LABELS, isPaymentProvider, type WalletTransaction } from "../../wallet.types";
import { WalletGuestGate } from "../wallet-guest-gate";
import { WithdrawRequestsTable } from "../withdraw/withdraw-requests-table";

const CREDIT_TYPES = new Set(["DEPOSIT", "PRIZE_WIN", "REFUND", "WITHDRAW_REFUND", "REGISTRATION_CASHBACK"]);
const KNOWN_TX_TYPES = new Set([
  "DEPOSIT",
  "WITHDRAW_REQUEST",
  "WITHDRAW_PAID",
  "WITHDRAW_REFUND",
  "GAME_ENTRY",
  "PRIZE_WIN",
  "REFUND",
  "ADMIN_ADJUSTMENT",
  "REGISTRATION_CASHBACK",
]);

const DEPOSIT_STATUS_TONES: Record<string, string> = {
  PENDING: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  APPROVED: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  REJECTED: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

const formatProvider = (provider: string) =>
  isPaymentProvider(provider) ? PROVIDER_LABELS[provider] : provider;

function RefreshButton({ isFetching, onRefresh }: { isFetching: boolean; onRefresh: () => void }) {
  const t = useTranslations("walletFlow");
  return (
    <button
      type="button"
      onClick={() => {
        haptics.selection();
        onRefresh();
      }}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground"
      aria-label={t("historyRefresh")}
    >
      <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} aria-hidden="true" />
    </button>
  );
}

function Pager({ pagination, onPage }: { pagination?: PaginationMeta; onPage: (page: number) => void }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages } = pagination;
  const btn =
    "flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card disabled:opacity-40";
  return (
    <div className="flex items-center justify-center gap-3 pt-1">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="text-xs font-bold tabular-nums text-muted-foreground">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        className={btn}
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function HistoryShell({
  title,
  fallbackHref = "/wallet",
  rightSlot,
  children,
}: {
  title: string;
  fallbackHref?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
}) {
  const { isAuthenticated, isLoading } = useAuth();
  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader title={title} fallbackHref={fallbackHref} rightSlot={isAuthenticated ? rightSlot : undefined} />
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-3xl border border-border bg-card" aria-hidden="true" />
      ) : isAuthenticated ? (
        children
      ) : (
        <WalletGuestGate />
      )}
    </div>
  );
}

const ListSkeleton = () => (
  <div className="space-y-2" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <div key={i} className="h-16 animate-pulse rounded-2xl border border-border bg-card" />
    ))}
  </div>
);

export function DepositHistoryScreen() {
  const t = useTranslations("walletFlow");
  const [page, setPage] = useState(1);
  const query = useMyDepositsQuery(page, 20);
  const deposits = query.data?.items ?? [];

  return (
    <HistoryShell
      title={t("depositHistoryTitle")}
      rightSlot={<RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />}
    >
      {query.isLoading ? (
        <ListSkeleton />
      ) : query.isError ? (
        <ErrorState
          title={t("depositHistoryCouldNotLoad")}
          action={
            <button type="button" onClick={() => void query.refetch()} className="text-xs font-black underline">
              {t("retry")}
            </button>
          }
        />
      ) : deposits.length === 0 ? (
        <EmptyState
          title={t("depositHistoryEmpty")}
          description={t("depositHistoryEmptyMessage")}
          action={
            <Link href="/wallet/deposit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white">
              {t("depositScreenTitle")}
            </Link>
          }
        />
      ) : (
        <ul className="space-y-2">
          {deposits.map((d) => (
            <li key={d.id} className="space-y-1.5 rounded-2xl border border-border bg-card p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-black text-foreground">{formatProvider(d.provider)}</p>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-black",
                    DEPOSIT_STATUS_TONES[d.status] ?? DEPOSIT_STATUS_TONES.PENDING,
                  )}
                >
                  {DEPOSIT_STATUS_TONES[d.status] ? t(`depositStatus${d.status}`) : d.status}
                </span>
              </div>
              <p className="text-xs tabular-nums text-foreground">
                {t("depositAmountRow", {
                  amount: formatMoney(d.amount) ?? `${d.amount} ${CURRENCY}`,
                })}
              </p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {t("depositRefRow", { ref: d.transactionRef })}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t("depositCreatedRow", { date: new Date(d.createdAt).toLocaleString() })}
              </p>
              {d.rejectionReason ? (
                <p className="rounded-lg bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-500">
                  {t("depositReasonRow", { reason: d.rejectionReason })}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Pager pagination={query.data?.pagination} onPage={setPage} />
    </HistoryShell>
  );
}

export function WithdrawalHistoryScreen() {
  const t = useTranslations("walletFlow");
  const [page, setPage] = useState(1);
  const query = useMyWithdrawalsQuery(page, 20);
  const items = query.data?.items ?? [];

  return (
    <HistoryShell
      title={t("withdrawHistoryTitle")}
      rightSlot={<RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />}
    >
      {query.isLoading ? (
        <ListSkeleton />
      ) : query.isError ? (
        <ErrorState
          title={t("withdrawHistoryCouldNotLoad")}
          action={
            <button type="button" onClick={() => void query.refetch()} className="text-xs font-black underline">
              {t("retry")}
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState title={t("withdrawHistoryEmpty")} description={t("withdrawHistoryEmptyMessage")} />
      ) : (
        <WithdrawRequestsTable items={items} showProvider />
      )}
      <Pager pagination={query.data?.pagination} onPage={setPage} />
    </HistoryShell>
  );
}

function TransactionRow({ tx }: { tx: WalletTransaction }) {
  const t = useTranslations("walletFlow");
  const isCredit =
    tx.balanceBefore !== undefined && tx.balanceAfter !== undefined && tx.balanceAfter !== tx.balanceBefore
      ? tx.balanceAfter > tx.balanceBefore
      : CREDIT_TYPES.has(tx.type) || (tx.type === "ADMIN_ADJUSTMENT" && tx.amount >= 0);
  const label = KNOWN_TX_TYPES.has(tx.type) ? t(`txType${tx.type}`) : t("txTypeOther");
  return (
    <li className="flex items-center justify-between gap-3 bg-card px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
            isCredit ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-500",
          )}
        >
          {isCredit ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-extrabold text-foreground">{label}</p>
          <p className="truncate text-[10px] tabular-nums text-muted-foreground">
            {new Date(tx.createdAt).toLocaleString()}
          </p>
          {tx.type === "WITHDRAW_REQUEST" ? (
            <p className="truncate text-[10px] text-amber-600 dark:text-amber-400">
              {t("txWithdrawRequestLockedNote")}
            </p>
          ) : null}
          {tx.description ? (
            <p className="truncate text-[10px] text-muted-foreground">{tx.description}</p>
          ) : null}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p
          className={cn(
            "text-sm font-black tabular-nums",
            isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground",
          )}
        >
          {isCredit ? "+" : "−"}
          {formatMoney(Math.abs(tx.amount)) ?? `${Math.abs(tx.amount)} ${CURRENCY}`}
        </p>
        {tx.balanceAfter !== undefined ? (
          <p className="text-[10px] tabular-nums text-muted-foreground">
            {t("txHistoryBalanceAfter", {
              amount:
                formatMoney(tx.balanceAfter)?.replace(` ${CURRENCY}`, "") ??
                tx.balanceAfter.toLocaleString(),
            })}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function TransactionHistoryScreen() {
  const t = useTranslations("walletFlow");
  const [page, setPage] = useState(1);
  const query = useTransactionsQuery(page, 25);
  const items = query.data?.items ?? [];
  const pagination = query.data?.pagination;

  return (
    <HistoryShell
      title={t("txHistoryTitle")}
      rightSlot={<RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />}
    >
      {query.isLoading ? (
        <ListSkeleton />
      ) : query.isError ? (
        <ErrorState
          title={t("txHistoryCouldNotLoad")}
          action={
            <button type="button" onClick={() => void query.refetch()} className="text-xs font-black underline">
              {t("retry")}
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState title={t("txHistoryEmpty")} description={t("txHistoryEmptyMessage")} />
      ) : (
        <>
          <p className="text-[11px] font-semibold text-muted-foreground">
            {t("txHistoryShowing", { count: items.length, total: pagination?.total ?? items.length })}
          </p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border shadow-sm">
            {items.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </ul>
        </>
      )}
      <Pager pagination={pagination} onPage={setPage} />
    </HistoryShell>
  );
}

"use client";

import React from "react";
import { Award, Play, Sparkles, Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useBigGameCurrentQuery } from "@/features/games";
import { useWalletQuery } from "@/features/wallet";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function BigGameHubPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { data: items = [], isLoading } = useBigGameCurrentQuery();
  const { data: wallet } = useWalletQuery();

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("bigGame")}
        subtitle="Jackpot rounds & Big Game ticket entries"
        fallbackHref="/play"
        rightSlot={
          <div className="flex items-center gap-1 rounded-xl border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-black text-amber-600 dark:text-amber-300 tabular-nums">
            <Ticket className="h-3.5 w-3.5" />
            <span>{wallet?.bigGameTicketBalance ?? 0}</span>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-3xl border border-border bg-card"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-sm space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
            <Award className="h-7 w-7" />
          </div>
          <h2 className="text-base font-black text-foreground">No Scheduled Big Game</h2>
          <p className="text-xs text-muted-foreground">
            Big Game slots are announced ahead of draw time. Regular live rounds are running in
            the main Arena.
          </p>
          <Link
            href="/play"
            className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            Back to Live Arena
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map(({ slot, session }) => {
            const targetSessionId = session?.id || slot.latestSession?.id;
            const prizeAmount =
              session?.fixedPrizeAmount ??
              session?.prizePool ??
              slot.fixedPrizeAmount ??
              0;

            return (
              <div
                key={slot.id}
                className="rounded-3xl border border-amber-500/40 bg-card p-4 shadow-md space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-amber-500" />
                      <h3 className="text-sm font-black text-foreground">
                        {slot.name || "Friends Big Game"}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Rule:{" "}
                      {getLocalizedRuleName(
                        slot.gameRule?.key,
                        locale,
                        slot.gameRule?.name,
                      )}
                    </p>
                  </div>

                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-600 dark:text-amber-300">
                    {session?.status || slot.status || "SCHEDULED"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-surface-raised p-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">
                      Jackpot Prize
                    </span>
                    <p className="text-sm font-black text-amber-500 tabular-nums">
                      {Number(prizeAmount).toLocaleString()} {CURRENCY}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">
                      Entry Fee
                    </span>
                    <p className="text-sm font-black text-foreground tabular-nums">
                      {slot.entryFee.toLocaleString()} {CURRENCY}
                    </p>
                  </div>
                </div>

                {targetSessionId ? (
                  <Link
                    href={`/play/${targetSessionId}`}
                    onClick={() => haptics.selection()}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-400 active:scale-[0.98]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Enter Big Game Room</span>
                  </Link>
                ) : (
                  <div className="rounded-2xl border border-border bg-surface-raised py-2.5 text-center text-xs font-bold text-muted-foreground">
                    Session opens shortly
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

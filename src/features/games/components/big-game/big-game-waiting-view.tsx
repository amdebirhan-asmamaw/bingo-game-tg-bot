"use client";

import React from "react";
import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BigGameRoundSummary, GameSession } from "../../games.types";
import { useMyCartelas } from "@/features/cartelas/cartelas.queries";
import { BigGameCollapsibleBanner } from "./big-game-collapsible-banner";
import { BigGamePremiumCard } from "./big-game-premium-card";

interface BigGameWaitingViewProps {
  session: GameSession;
  title?: string;
  heldWaitingForLiveSlot?: boolean;
  blockingLiveGame?: { playCode?: string | null } | null;
  finishedRounds?: BigGameRoundSummary[];
}

export function BigGameWaitingView({
  session,
  title,
  heldWaitingForLiveSlot = false,
  blockingLiveGame,
  finishedRounds = [],
}: BigGameWaitingViewProps) {
  const t = useTranslations("bigGameFlow");
  const { data: myCartelas = [] } = useMyCartelas(session.id);

  const myRegisteredNumbers = myCartelas
    .filter((c) => c.sessionId === session.id && c.status !== "CANCELLED")
    .map((c) => c.cartelaNumber)
    .sort((a, b) => a - b);

  const waitingBody = heldWaitingForLiveSlot
    ? blockingLiveGame?.playCode
      ? t("waitingBodyWithBlocker", { code: blockingLiveGame.playCode })
      : t("waitingBody")
    : t("startingSoonBody");

  return (
    <div className="space-y-3">
      {/* Waiting Status Card */}
      <BigGamePremiumCard>
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-[#F5C542]">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-foreground">
                {t("readyTitle")}
              </h2>
              <p className="text-[11px] font-medium text-muted-foreground">
                {title || session.staticCode || t("title")}
              </p>
            </div>
          </div>

          <p className="text-xs font-semibold text-foreground/90 leading-relaxed">
            {waitingBody}
          </p>

          {/* User's Registered Cartelas Chips */}
          {myRegisteredNumbers.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-border/60">
              <span className="text-[11px] font-bold text-muted-foreground">
                {t("yourCartelas")} ({myRegisteredNumbers.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {myRegisteredNumbers.map((num) => (
                  <span
                    key={num}
                    className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-black tabular-nums text-amber-700 dark:text-[#F5C542]"
                  >
                    #{num}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </BigGamePremiumCard>

      {/* Collapsible Details */}
      <BigGameCollapsibleBanner
        session={session}
        finishedRounds={finishedRounds}
        compact={true}
      />
    </div>
  );
}

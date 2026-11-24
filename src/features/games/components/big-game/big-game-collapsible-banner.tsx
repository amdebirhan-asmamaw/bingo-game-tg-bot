"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Clock, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BigGameRoundSummary, GameSession } from "../../games.types";
import { formatBigGameCountdown } from "../../domain/big-game-phase";
import { useServerNow } from "../../hooks/use-server-now";
import { haptics } from "@/lib/telegram/haptics";
import { BigGameMetadataSection } from "./big-game-metadata-section";
import { BigGamePremiumCard } from "./big-game-premium-card";

interface BigGameCollapsibleBannerProps {
  session: GameSession;
  title?: string;
  countdownLabel?: string | null;
  countdownTarget?: string | null;
  finishedRounds?: BigGameRoundSummary[];
  compact?: boolean;
  initiallyExpanded?: boolean;
}

export function BigGameCollapsibleBanner({
  session,
  title,
  countdownLabel,
  countdownTarget,
  finishedRounds = [],
  compact = false,
  initiallyExpanded = false,
}: BigGameCollapsibleBannerProps) {
  const t = useTranslations("bigGameFlow");
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const nowMs = useServerNow();

  const displayTitle = title || session.staticCode || t("title");
  const hasMultipleRounds = Boolean(session.roundCount && session.roundCount > 1);
  const countdownText = countdownTarget
    ? formatBigGameCountdown(countdownTarget, nowMs, { compact: false })
    : null;

  return (
    <BigGamePremiumCard compact={compact && !expanded}>
      <div className="space-y-2">
        {/* Banner Top Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-[#F5C542]">
              <Trophy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-black text-foreground">
                {displayTitle}
              </h2>
              {hasMultipleRounds && (
                <p className="text-[11px] font-bold text-amber-600 dark:text-[#F5C542]">
                  {t("roundOf", {
                    current: session.roundIndex ?? 1,
                    total: session.roundCount ?? 1,
                  })}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setExpanded((prev) => !prev);
            }}
            className="flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-[#F5C542] active:scale-95 transition"
          >
            <span>{expanded ? t("hideDetails") : t("showDetails")}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Countdown Row */}
        {countdownTarget && countdownLabel && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-surface-raised/80 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              <span>{countdownLabel}</span>
            </div>
            <span className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-black tabular-nums text-amber-700 dark:text-[#F5C542]">
              {countdownText}
            </span>
          </div>
        )}

        {/* Expandable Metadata Section */}
        {expanded && (
          <BigGameMetadataSection
            session={session}
            finishedRounds={finishedRounds}
            compact={compact}
          />
        )}
      </div>
    </BigGamePremiumCard>
  );
}

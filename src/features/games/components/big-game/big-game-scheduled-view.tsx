"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { BigGameRoundSummary, GameSession } from "../../games.types";
import { BigGameCollapsibleBanner } from "./big-game-collapsible-banner";

interface BigGameScheduledViewProps {
  session: GameSession;
  title?: string;
  finishedRounds?: BigGameRoundSummary[];
}

export function BigGameScheduledView({
  session,
  title,
  finishedRounds = [],
}: BigGameScheduledViewProps) {
  const t = useTranslations("bigGameFlow");

  return (
    <div className="space-y-3">
      <BigGameCollapsibleBanner
        session={session}
        title={title || session.staticCode || t("scheduledTitle")}
        countdownLabel={t("registrationOpensIn")}
        countdownTarget={session.registrationOpensAt}
        finishedRounds={finishedRounds}
        initiallyExpanded={true}
      />
    </div>
  );
}

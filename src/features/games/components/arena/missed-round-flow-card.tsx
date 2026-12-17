"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";

interface MissedRoundFlowCardProps {
  liveGameName: string;
  nextGameName: string;
}

/**
 * Collapsible explanation card shown below `MissedLiveGamePreview` during
 * missed-round registration (mirrors mobile `_MissedRoundFlowCard`).
 */
export function MissedRoundFlowCard({
  liveGameName,
  nextGameName,
}: MissedRoundFlowCardProps) {
  const t = useTranslations("arena");
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      data-testid="missed-round-flow-card"
      className="rounded-2xl border border-live-cluster-border bg-live-cluster/95 px-3 py-2 shadow-xs"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => {
          haptics.selection();
          setExpanded((v) => !v);
        }}
        className="flex w-full items-start justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-[#F5C542]" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black text-primary dark:text-[#F5C542]">
              {t("missedFlowTitle")}
            </p>
            {!expanded && (
              <div className="mt-0.5 space-y-0.5">
                <p className="truncate text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  {t("missedFlowCollapsedMissed", { gameName: liveGameName })}
                </p>
                <p className="line-clamp-2 text-[10px] font-bold leading-snug text-primary/90 dark:text-[#F5C542]/90">
                  {t("missedFlowCollapsedNextReady", { gameName: nextGameName })}
                </p>
              </div>
            )}
          </div>
        </div>
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-primary/80 dark:text-[#F5C542]/85">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-2 space-y-1.5 border-t border-border/60 pt-2">
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5">
            <p className="text-[10px] font-black text-amber-800 dark:text-amber-300">
              {t("missedFlowCurrentTitle")} · {liveGameName}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              {t("spectatingBody")}
            </p>
          </div>
          <div className="rounded-xl border border-primary/25 bg-primary/8 px-2.5 py-1.5 dark:border-[#F5C542]/25 dark:bg-[#F5C542]/10">
            <p className="text-[10px] font-black text-primary dark:text-[#F5C542]">
              {t("nextGameOpen")} · {nextGameName}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              {t("missedFlowRegisterBridge")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

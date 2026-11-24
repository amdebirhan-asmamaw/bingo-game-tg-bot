"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { useSecondsUntil } from "../../hooks/use-server-now";
import type { GameSession } from "../../games.types";
import { GameCompactInfoBar } from "./game-compact-info-bar";

interface RegistrationOpenClusterProps {
  session: GameSession;
  ruleKey: string;
  ruleName: string;
  myRegisteredCount: number;
}

function formatMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Unified top cluster for Registration Open (mirrors mobile `CollapsibleRegistrationOpenCluster`
 * + `RegistrationOpenPulse`):
 * - Animated casino-purple/gold pulse bar alternating between the Rule Name and "REGISTRATION OPEN"
 * - Server-synced `Closes M:SS` badge on the right
 * - Collapsible 4-stat `GameCompactInfoBar` drawer underneath
 */
export function RegistrationOpenCluster({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
}: RegistrationOpenClusterProps) {
  const t = useTranslations("arena");
  const [expanded, setExpanded] = useState(true);
  const [showRuleSlide, setShowRuleSlide] = useState(true);
  const secondsLeft = useSecondsUntil(session.scheduledStartAt ?? null);
  const hasTimer = Boolean(session.scheduledStartAt);
  const isUrgent = hasTimer && secondsLeft > 0 && secondsLeft <= 10;

  useEffect(() => {
    const id = window.setInterval(() => setShowRuleSlide((v) => !v), 2800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rounded-2xl border border-live-cluster-border bg-live-cluster p-1.5 shadow-sm">
      <div className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#2B0A57] px-3 py-2 text-white shadow-inner">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
          <span
            key={showRuleSlide ? "rule" : "open"}
            className="truncate text-xs font-black uppercase tracking-wider text-[#F5C542] animate-in fade-in-0 duration-300"
          >
            {showRuleSlide ? ruleName : t("registrationOpen")}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasTimer && (
            <span
              className={cn(
                "rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums",
                isUrgent
                  ? "bg-rose-500 text-white animate-pulse"
                  : "bg-[#F5C542] text-[#2B0A57]",
              )}
              aria-live="off"
            >
              {t("closesIn", { time: formatMmSs(secondsLeft) })}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setExpanded((v) => !v);
            }}
            aria-expanded={expanded}
            aria-label={t("gameInfo")}
            className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white active:scale-95"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="pt-1.5 animate-in fade-in-0 duration-150">
          <GameCompactInfoBar
            session={session}
            ruleKey={ruleKey}
            ruleName={ruleName}
            myRegisteredCount={myRegisteredCount}
            variant="registrationOpen"
          />
        </div>
      )}
    </div>
  );
}

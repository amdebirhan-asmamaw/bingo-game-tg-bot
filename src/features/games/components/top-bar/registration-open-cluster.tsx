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
  totalRegisteredCount?: number | null;
  /** True while a concurrent live game blocks this next round from starting (hides countdown timer). */
  deferCountdown?: boolean;
}

function formatMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Unified top cluster for Registration Open (mirrors mobile `CollapsibleRegistrationOpenCluster`
 * + `RegistrationOpenPulse`):
 * - During missed-round overlap (`deferCountdown`), mirrors mobile's calm cream/purple header
 *   with centered rule name, `info` toggle, and `"Next game starts soon"` pill;
 * - During active countdown, shows animated casino-purple/gold pulse bar + `Closes M:SS` badge;
 * - Collapsible 4-stat `GameCompactInfoBar` drawer underneath (`GAME | ENTRY | PRIZE | REG`).
 */
export function RegistrationOpenCluster({
  session,
  ruleKey,
  ruleName,
  myRegisteredCount,
  totalRegisteredCount,
  deferCountdown = false,
}: RegistrationOpenClusterProps) {
  const t = useTranslations("arena");
  const [expanded, setExpanded] = useState(true);
  const [showRuleSlide, setShowRuleSlide] = useState(true);
  const secondsLeft = useSecondsUntil(deferCountdown ? null : (session.scheduledStartAt ?? null));
  const hasTimer = !deferCountdown && Boolean(session.scheduledStartAt);
  const isUrgent = hasTimer && secondsLeft > 0 && secondsLeft <= 10;

  useEffect(() => {
    if (deferCountdown) return;
    const id = window.setInterval(() => setShowRuleSlide((v) => !v), 2800);
    return () => window.clearInterval(id);
  }, [deferCountdown]);

  return (
    <div
      data-testid="registration-open-cluster"
      className="rounded-2xl border border-live-cluster-border bg-live-cluster p-1.5 shadow-sm"
    >
      {deferCountdown ? (
        <div className="space-y-1.5 px-2 pb-1 pt-0.5">
          <div className="relative flex items-center justify-center">
            <span className="truncate px-12 text-center text-base font-black tracking-tight text-foreground dark:text-[#F5C542]">
              {ruleName}
            </span>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setExpanded((v) => !v);
              }}
              aria-expanded={expanded}
              aria-label={t("gameInfo")}
              className="absolute right-0 inline-flex h-6 items-center gap-0.5 rounded-lg px-1 text-[10px] font-bold text-muted-foreground active:scale-95"
            >
              <span>info</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex justify-center">
            <span className="rounded-full bg-surface-muted/95 px-3 py-1 text-[11px] font-bold text-foreground/90">
              {t("nextGameStartsSoon")}
            </span>
          </div>
        </div>
      ) : (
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
      )}

      {expanded && (
        <div className="pt-1.5 animate-in fade-in-0 duration-150">
          <GameCompactInfoBar
            session={session}
            ruleKey={ruleKey}
            ruleName={ruleName}
            myRegisteredCount={myRegisteredCount}
            totalRegisteredCount={totalRegisteredCount}
            variant="registrationOpen"
          />
        </div>
      )}
    </div>
  );
}

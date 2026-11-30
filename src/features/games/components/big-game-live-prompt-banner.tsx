"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Trophy, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { resolveBigGamePhase } from "../domain/big-game-phase";
import { useBigGameCurrentQuery, useDisplayConfig } from "../games.queries";
import type { GameSession, OperationsSnapshot } from "../games.types";
import { useRerenderAt } from "../hooks/use-server-now";

const DISMISS_STORAGE_KEY = "fb_big_game_prompt_dismissed_key";

type PromptKind = "held" | "registrationOpen" | "finishedFollowUp" | "playing";

function readDismissedKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeDismissedKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DISMISS_STORAGE_KEY, key);
  } catch {
    // ignore storage errors
  }
}

interface BigGameLivePromptBannerProps {
  currentSession: GameSession | null | undefined;
  operations: OperationsSnapshot | undefined;
  embedded?: boolean;
}

/**
 * Compact dismissible strip shown inside normal live arena play when Big Game
 * is actionable (mirrors Flutter `BigGameLivePromptBanner`).
 */
export function BigGameLivePromptBanner({
  currentSession,
  operations,
  embedded = false,
}: BigGameLivePromptBannerProps) {
  const t = useTranslations("arena");
  const { data: displayConfig } = useDisplayConfig();
  const { data: bigGame } = useBigGameCurrentQuery();
  // The Big Game phase only changes at these deadlines: no 1s re-render of the banner.
  const nowMs = useRerenderAt([
    bigGame?.session?.registrationOpensAt,
    bigGame?.session?.scheduledStartAt,
    bigGame?.session?.nextRoundStartsAt,
  ]);
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => readDismissedKey());

  const computed = useMemo(() => {
    if (!displayConfig?.bigGameAnnouncementEnabled) return null;
    if (embedded || currentSession?.isBigGame) return null;

    const elsewhere = operations?.bigGameLiveElsewhere ?? null;
    const bgSession = bigGame?.session ?? null;
    const phase = resolveBigGamePhase(
      bgSession
        ? { ...bgSession, heldWaitingForLiveSlot: bigGame?.heldWaitingForLiveSlot }
        : null,
      nowMs,
    );

    const nextRound = bgSession
      ? bigGame?.nextRoundRegistration ?? null
      : null;
    const nextRegOpenWhileLive =
      phase === "live" &&
      nextRound != null &&
      (Boolean(nextRound.registrationOpen) || nextRound.status === "READY");

    const finishedWithFollowUp =
      phase === "finishedReview" &&
      bgSession != null &&
      (bgSession.roundIndex ?? 1) < (bgSession.roundCount ?? 1) &&
      (nextRound != null || bgSession.nextRoundStartsAt != null);

    const publicHasBigGame =
      elsewhere != null ||
      (operations?.registrationOpenGame?.isBigGame ?? false) ||
      (operations?.liveGame?.isBigGame ?? false);

    const shouldShow =
      publicHasBigGame ||
      bigGame?.heldWaitingForLiveSlot === true ||
      phase === "live" ||
      phase === "registrationOpen" ||
      phase === "waitingToPlay" ||
      finishedWithFollowUp;

    if (!shouldShow) return null;

    let kind: PromptKind = "playing";
    if (
      elsewhere?.phase === "held" ||
      bigGame?.heldWaitingForLiveSlot ||
      phase === "waitingToPlay"
    ) {
      kind = "held";
    } else if (
      phase === "registrationOpen" ||
      nextRegOpenWhileLive ||
      operations?.registrationOpenGame?.isBigGame
    ) {
      kind = "registrationOpen";
    } else if (phase === "finishedReview") {
      kind = "finishedFollowUp";
    }

    const refSessionId =
      elsewhere?.sessionId ??
      nextRound?.id ??
      bgSession?.id ??
      operations?.registrationOpenGame?.id ??
      operations?.liveGame?.id ??
      "big-game";
    const regRound =
      nextRound?.roundIndex ??
      bgSession?.roundIndex ??
      operations?.registrationOpenGame?.roundIndex ??
      1;
    const playRound = bgSession?.roundIndex ?? 1;
    const contextKey = `${kind}:${refSessionId}:${regRound}:${playRound}`;

    return { kind, contextKey, regRound };
  }, [displayConfig, embedded, currentSession, operations, bigGame, nowMs]);

  if (!computed || dismissedKey === computed.contextKey) {
    return null;
  }

  const label =
    computed.kind === "held"
      ? t("category.BIG_GAME") + " · " + t("waiting")
      : computed.kind === "registrationOpen"
        ? `${t("category.BIG_GAME")} · ${t("registrationOpen")}`
        : computed.kind === "finishedFollowUp"
          ? `${t("category.BIG_GAME")} · ${t("roundOf", { index: computed.regRound, count: bigGame?.session.roundCount ?? computed.regRound })}`
          : t("bigGameLive");

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-2.5 py-1.5 text-amber-800 dark:text-[#F5C542]">
      <Link
        href="/play/big-game"
        onClick={() => haptics.selection()}
        className="flex min-w-0 flex-1 items-center gap-2 text-xs font-black"
      >
        <Trophy className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
      </Link>
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          writeDismissedKey(computed.contextKey);
          setDismissedKey(computed.contextKey);
        }}
        aria-label={t("close")}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-current/80 hover:bg-amber-500/20"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

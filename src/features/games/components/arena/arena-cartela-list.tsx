"use client";

import { memo, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { CartelaCard, type CartelaBlockInfo } from "@/features/cartelas/components/cartela-card";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { BingoClaimPill } from "@/features/claims/components/bingo-claim-pill";
import { isQuietAutoBingoFailure } from "@/features/claims/claim-eligibility";
import { IDLE_CLAIM, type ClaimSnapshot } from "@/features/claims/claim-store";
import type { CardClaimState } from "@/features/claims/claims.types";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { sortArenaEntries, type SortableArenaEntry } from "../../arena-sort";
import type { CartelaPatternEvaluation } from "../../cartela-pattern-evaluator";
import type { CalledProgress } from "../../hooks/use-arena-marks";
import {
  EMPTY_PATTERN_OVERLAY,
  isPatternOverlayEmpty,
} from "../../patterns/cartela-pattern-overlay";
import { CartelaPatternOverlaySvg } from "../../patterns/components/cartela-pattern-overlay-svg";

export const LIVE_CARTELA_GRID_CLASS = "grid grid-cols-2 gap-1.5 items-start";

const KNOWN_REASONS = new Set(["INVALID_PATTERN", "INVALID_LATE_CLAIM", "ALREADY_BLOCKED", "ALREADY_WINNER"]);

export interface ArenaCartelaEntry {
  cartela: Cartela;
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
  /** Progress against called numbers: drives the BINGO pill. */
  progress: CalledProgress;
  /** Progress against the player's marks: drives the remains-first sort. */
  sort: SortableArenaEntry["sort"];
}

interface ArenaCartelaItemProps {
  cartela: Cartela;
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
  /** Pattern complete on called numbers (manual dabs on uncalled numbers don't count). */
  claimReady: boolean;
  calledOnCardKey: string;
  lastCalledOnCard: number | null;
  claim: CardClaimState;
  claimsOpen: boolean;
  /** Post-game review: no BINGO / dabbing; game-end blocks shown as plain finished cards. */
  reviewMode: boolean;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
  onClaim: (gameCartelaId: string) => void;
}

const ArenaCartelaItem = memo(function ArenaCartelaItem({
  cartela,
  marks,
  evalResult,
  claimReady,
  calledOnCardKey,
  lastCalledOnCard,
  claim,
  claimsOpen,
  reviewMode,
  onToggleMark,
  onClaim,
}: ArenaCartelaItemProps) {
  const t = useTranslations("arena");
  const markedIndices = useMemo(() => new Set(marks), [marks]);
  const calledOnCard = useMemo(
    () => new Set(calledOnCardKey ? calledOnCardKey.split(",").map(Number) : []),
    [calledOnCardKey],
  );
  const showProgressOverlay = evalResult.isClaimReady || !reviewMode;
  const patternCells = useMemo(
    () =>
      new Set(
        evalResult.isClaimReady
          ? evalResult.completedPatternCells
          : !reviewMode
            ? evalResult.partialPatternCells
            : [],
      ),
    [evalResult, reviewMode],
  );
  const progressOverlay = showProgressOverlay ? evalResult.progressOverlay : EMPTY_PATTERN_OVERLAY;
  const oneAwayCells = useMemo(
    () => new Set(evalResult.isOneAway ? evalResult.oneAwayCellIndices : []),
    [evalResult],
  );
  const handleToggle = useCallback((cellIndex: number) => onToggleMark(cartela.id, cellIndex), [cartela.id, onToggleMark]);
  const handleClaim = useCallback(() => onClaim(cartela.id), [cartela.id, onClaim]);

  const claimStatus =
    claim.phase === "valid" ? "WINNER" : claim.phase === "invalid" ? "BLOCKED" : cartela.status;
  // A finished game blocks every non-winning card (no reason attached): that is the
  // game ending, not a rejected claim — show it as a plain finished card.
  const status =
    reviewMode && claimStatus === "BLOCKED" && claim.phase !== "invalid" && !cartela.blockReason
      ? "REGISTERED"
      : claimStatus;
  const cardClaimable = status === "REGISTERED" && !reviewMode;

  const blockInfo = useMemo<CartelaBlockInfo | null>(() => {
    if (status === "BLOCKED") {
      const code = claim.reasonCode ?? cartela.blockReason ?? null;
      const key = code && KNOWN_REASONS.has(code) ? code : "UNKNOWN";
      const ball = cartela.activeNumberWhenBlocked;
      return {
        reasonText: t(`blockReason.${key}`),
        ballLabel: ball ? `${ball.letter}-${ball.number}` : null,
      };
    }
    if (claim.phase === "failed" && !isQuietAutoBingoFailure(claim.reasonCode)) {
      return { reasonText: t("claimFailedRetry") };
    }
    return null;
  }, [status, claim.reasonCode, claim.phase, cartela.blockReason, cartela.activeNumberWhenBlocked, t]);

  return (
    <CartelaCard
      density="live"
      cartelaNumber={cartela.cartelaNumber}
      matrix={cartela.matrix}
      markedIndices={markedIndices}
      calledNumbersSet={calledOnCard}
      onToggleMark={handleToggle}
      patternCells={patternCells}
      oneAwayCells={oneAwayCells}
      isReady={evalResult.isClaimReady}
      isOneAway={evalResult.isOneAway}
      status={status}
      lastCalledNumber={lastCalledOnCard}
      showDabberPicker={cardClaimable}
      isInteractive={!reviewMode}
      blockInfo={blockInfo}
      overlay={
        !isPatternOverlayEmpty(progressOverlay) ? (
          <CartelaPatternOverlaySvg overlay={progressOverlay} />
        ) : undefined
      }
      headerAction={
        cardClaimable ? (
          <BingoClaimPill
            phase={isQuietAutoBingoFailure(claim.reasonCode) ? "idle" : claim.phase}
            isReady={claimReady}
            canClaim={claimsOpen}
            onClaim={handleClaim}
          />
        ) : null
      }
    />
  );
});

interface ArenaCartelaListProps {
  entries: ArenaCartelaEntry[];
  calledOnCardKeys: ReadonlyMap<string, string>;
  lastCalledNumber: number | null;
  claims: ClaimSnapshot;
  claimsOpen: boolean;
  /** Post-game review: SMART puts winning cards first. */
  reviewMode?: boolean;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
  onClaim: (gameCartelaId: string) => void;
}

/**
 * Unconditional 2-column live cartela grid matching mobile `LiveRegisteredCartelaList`
 * (`crossAxisCount: 2, mainAxisSpacing: 6, crossAxisSpacing: 6`).
 */
export function ArenaCartelaList({
  entries,
  calledOnCardKeys,
  lastCalledNumber,
  claims,
  claimsOpen,
  reviewMode = false,
  onToggleMark,
  onClaim,
}: ArenaCartelaListProps) {
  const t = useTranslations("arena");

  const sorted = useMemo(() => {
    // Settled status comes from the claim store when it is ahead of the cartela query.
    const withStatus = entries.map((entry) => {
      const phase = claims.get(entry.cartela.id)?.phase;
      const claimStatus: Cartela["status"] =
        phase === "valid" ? "WINNER" : phase === "invalid" ? "BLOCKED" : entry.cartela.status;
      // Same rule as the card itself: a game-end block in review is a plain finished card.
      const status: Cartela["status"] =
        reviewMode && claimStatus === "BLOCKED" && phase !== "invalid" && !entry.cartela.blockReason
          ? "REGISTERED"
          : claimStatus;
      return status === entry.cartela.status ? entry : { ...entry, cartela: { ...entry.cartela, status } };
    });
    const order = sortArenaEntries(withStatus).map((e) => e.cartela.id);
    const byId = new Map(entries.map((e) => [e.cartela.id, e]));
    return order.map((id) => byId.get(id)!);
  }, [entries, reviewMode, claims]);

  const handleToggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => {
      haptics.selection();
      void soundEffects.playSound("card_dab");
      onToggleMark(cartelaId, cellIndex);
    },
    [onToggleMark],
  );

  if (entries.length === 0) return null;

  return (
    <section aria-label={t("myCartelas", { count: entries.length })}>
      <div data-testid="live-cartela-grid" className={LIVE_CARTELA_GRID_CLASS}>
        {sorted.map(({ cartela, marks, evalResult, progress }) => {
          const calledOnCardKey = calledOnCardKeys.get(cartela.id) ?? "";
          // Substring test on the delimited key: no per-card array allocation per render.
          const lastOnCard =
            lastCalledNumber != null && `,${calledOnCardKey},`.includes(`,${lastCalledNumber},`)
              ? lastCalledNumber
              : null;
          return (
            <ArenaCartelaItem
              key={cartela.id}
              cartela={cartela}
              marks={marks}
              evalResult={evalResult}
              claimReady={progress.hasLocalPatternComplete}
              calledOnCardKey={calledOnCardKey}
              lastCalledOnCard={lastOnCard}
              claim={claims.get(cartela.id) ?? IDLE_CLAIM}
              claimsOpen={claimsOpen}
              reviewMode={reviewMode}
              onToggleMark={handleToggleMark}
              onClaim={onClaim}
            />
          );
        })}
      </div>
    </section>
  );
}

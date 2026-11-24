"use client";

import { memo, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { CartelaCard, type CartelaBlockInfo } from "@/features/cartelas/components/cartela-card";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { BingoClaimPill } from "@/features/claims/components/bingo-claim-pill";
import { IDLE_CLAIM, type ClaimSnapshot } from "@/features/claims/claim-store";
import type { CardClaimState } from "@/features/claims/claims.types";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import type { CartelaPatternEvaluation } from "../../cartela-pattern-evaluator";
import type { ArenaSortMode } from "../called-ball-strip";

export const LIVE_CARTELA_GRID_CLASS = "grid grid-cols-2 gap-1.5 items-start";

const SORT_STORAGE_KEY = "fb_cartela_sort_mode";
const KNOWN_REASONS = new Set(["INVALID_PATTERN", "INVALID_LATE_CLAIM", "ALREADY_BLOCKED", "ALREADY_WINNER"]);

export function readArenaSortMode(): ArenaSortMode {
  try {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(SORT_STORAGE_KEY) : null;
    return saved === "smart" || saved === "lines" || saved === "manual" ? saved : "smart";
  } catch {
    return "smart";
  }
}

export function persistArenaSortMode(mode: ArenaSortMode): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(SORT_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export interface ArenaCartelaEntry {
  cartela: Cartela;
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
}

interface ArenaCartelaItemProps {
  cartela: Cartela;
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
  calledOnCardKey: string;
  lastCalledOnCard: number | null;
  claim: CardClaimState;
  claimsOpen: boolean;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
  onClaim: (gameCartelaId: string) => void;
}

const ArenaCartelaItem = memo(function ArenaCartelaItem({
  cartela,
  marks,
  evalResult,
  calledOnCardKey,
  lastCalledOnCard,
  claim,
  claimsOpen,
  onToggleMark,
  onClaim,
}: ArenaCartelaItemProps) {
  const t = useTranslations("arena");
  const markedIndices = useMemo(() => new Set(marks), [marks]);
  const calledOnCard = useMemo(
    () => new Set(calledOnCardKey ? calledOnCardKey.split(",").map(Number) : []),
    [calledOnCardKey],
  );
  const patternCells = useMemo(
    () => new Set(evalResult.isClaimReady ? evalResult.completedPatternCells : []),
    [evalResult],
  );
  const oneAwayCells = useMemo(
    () => new Set(evalResult.isOneAway ? evalResult.oneAwayCellIndices : []),
    [evalResult],
  );
  const handleToggle = useCallback((cellIndex: number) => onToggleMark(cartela.id, cellIndex), [cartela.id, onToggleMark]);
  const handleClaim = useCallback(() => onClaim(cartela.id), [cartela.id, onClaim]);

  const status =
    claim.phase === "valid" ? "WINNER" : claim.phase === "invalid" ? "BLOCKED" : cartela.status;
  const cardClaimable = status === "REGISTERED";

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
    if (claim.phase === "failed") {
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
      blockInfo={blockInfo}
      headerAction={
        cardClaimable ? (
          <BingoClaimPill
            phase={claim.phase}
            isReady={evalResult.isClaimReady}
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
  sortMode?: ArenaSortMode;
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
  sortMode = "smart",
  onToggleMark,
  onClaim,
}: ArenaCartelaListProps) {
  const t = useTranslations("arena");

  const sorted = useMemo(() => {
    const list = [...entries];
    if (sortMode === "smart") list.sort((a, b) => b.evalResult.sortScore - a.evalResult.sortScore);
    else if (sortMode === "lines") {
      list.sort((a, b) => b.evalResult.completedClassicLineCount - a.evalResult.completedClassicLineCount);
    } else list.sort((a, b) => a.cartela.cartelaNumber - b.cartela.cartelaNumber);
    return list;
  }, [entries, sortMode]);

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
        {sorted.map(({ cartela, marks, evalResult }) => {
          const calledOnCardKey = calledOnCardKeys.get(cartela.id) ?? "";
          const lastOnCard =
            lastCalledNumber != null && calledOnCardKey.split(",").includes(String(lastCalledNumber))
              ? lastCalledNumber
              : null;
          return (
            <ArenaCartelaItem
              key={cartela.id}
              cartela={cartela}
              marks={marks}
              evalResult={evalResult}
              calledOnCardKey={calledOnCardKey}
              lastCalledOnCard={lastOnCard}
              claim={claims.get(cartela.id) ?? IDLE_CLAIM}
              claimsOpen={claimsOpen}
              onToggleMark={handleToggleMark}
              onClaim={onClaim}
            />
          );
        })}
      </div>
    </section>
  );
}

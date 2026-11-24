"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import { BingoClaimPill } from "@/features/claims/components/bingo-claim-pill";
import { IDLE_CLAIM, type ClaimSnapshot } from "@/features/claims/claim-store";
import type { CardClaimState } from "@/features/claims/claims.types";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";
import { cn } from "@/lib/utils";
import type { CartelaPatternEvaluation } from "../../cartela-pattern-evaluator";
import { BlockReasonNote } from "./block-reason-note";

type SortMode = "smart" | "lines" | "manual";
const SORT_MODES: readonly SortMode[] = ["smart", "lines", "manual"];
const SORT_STORAGE_KEY = "fb_cartela_sort_mode";

function readSortMode(): SortMode {
  try {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(SORT_STORAGE_KEY) : null;
    return saved === "smart" || saved === "lines" || saved === "manual" ? saved : "smart";
  } catch {
    return "smart";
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
  /** The latest ball, only when it is on this card (so other cards don't re-render). */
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

  // Claim outcome wins over the (possibly stale) card status from the last fetch.
  const status =
    claim.phase === "valid" ? "WINNER" : claim.phase === "invalid" ? "BLOCKED" : cartela.status;
  const cardClaimable = status === "REGISTERED";

  return (
    <CartelaCard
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
      footer={
        status === "BLOCKED" ? (
          <BlockReasonNote
            reasonCode={claim.reasonCode ?? cartela.blockReason ?? null}
            ball={cartela.activeNumberWhenBlocked ?? null}
          />
        ) : claim.phase === "failed" ? (
          <p className="mt-2 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            Claim verification timed out or failed — tap RETRY to submit again.
          </p>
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
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
  onClaim: (gameCartelaId: string) => void;
}

export function ArenaCartelaList({
  entries,
  calledOnCardKeys,
  lastCalledNumber,
  claims,
  claimsOpen,
  onToggleMark,
  onClaim,
}: ArenaCartelaListProps) {
  const t = useTranslations("arena");
  const [sortMode, setSortMode] = useState<SortMode>(readSortMode);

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
    <section className="pt-1" aria-label={t("myCartelas", { count: entries.length })}>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
          {t("myCartelas", { count: entries.length })}
        </h3>
        {entries.length > 1 && (
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
            {SORT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSortMode(mode);
                  try {
                    window.localStorage.setItem(SORT_STORAGE_KEY, mode);
                  } catch {
                    // ignore
                  }
                }}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition",
                  sortMode === mode
                    ? "bg-purple-700 font-black text-white dark:bg-amber-500 dark:text-slate-950"
                    : "text-muted-foreground",
                )}
              >
                {t(`sort.${mode}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 justify-items-center gap-3 min-[560px]:grid-cols-2">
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

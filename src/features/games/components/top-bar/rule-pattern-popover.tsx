"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, LayoutGrid } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { haptics } from "@/lib/telegram/haptics";
import { BingoBoard, PREVIEW_CELLS, type BoardSize } from "@/components/game/bingo-board";
import { cn } from "@/lib/utils";
import { buildCartelaPatternOverlay } from "../../patterns/cartela-pattern-overlay";
import { CartelaPatternOverlaySvg } from "../../patterns/components/cartela-pattern-overlay-svg";
import {
  getLocalizedRuleDescription,
  getLocalizedRuleSamples,
} from "../../patterns/game-rule-catalog";

interface RulePatternPopoverProps {
  ruleKey?: string | null;
  ruleName: string;
  /** `"chip"` wraps the rule name + visual badge as a full-cell trigger; `"icon"` is a compact pill button. */
  variant?: "chip" | "icon";
  /** Optional eyebrow label shown inside the `"chip"` variant (e.g. "GAME" or "NOW PLAYING · #CODE"). */
  eyebrow?: string;
  className?: string;
}

/**
 * Interactive winning-rule visual preview (mirrors mobile `_RuleStatChip` + `showGameRuleDetailDialog`):
 * renders a clear `"View pattern"` / `"በምስል እይ"` trigger that opens a localized `BottomSheet`
 * with the rule description, interactive sample switcher, and 5×5 pattern board.
 */
export function RulePatternPopover({
  ruleKey,
  ruleName,
  variant = "icon",
  eyebrow,
  className,
}: RulePatternPopoverProps) {
  const t = useTranslations("arena");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [sampleIdx, setSampleIdx] = useState(0);

  const samples = useMemo(() => getLocalizedRuleSamples(ruleKey, locale), [ruleKey, locale]);
  const sample = samples[sampleIdx % samples.length] ?? samples[0];
  const description = useMemo(
    () => getLocalizedRuleDescription(ruleKey, locale),
    [ruleKey, locale],
  );
  const previewOverlay = useMemo(
    () =>
      sample
        ? buildCartelaPatternOverlay([{ key: ruleKey ?? undefined, cellIndices: sample.cells }], sample.cells)
        : undefined,
    [ruleKey, sample],
  );

  const openPreview = () => {
    haptics.selection();
    setSampleIdx(0);
    setOpen(true);
  };

  return (
    <>
      {variant === "chip" ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openPreview();
          }}
          aria-label={`${ruleName} — ${t("viewVisually")}`}
          aria-expanded={open}
          className={cn(
            "group flex w-full min-w-0 flex-col items-start gap-0.5 rounded-lg border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-left transition hover:border-purple-500/50 active:scale-[0.98] dark:border-amber-400/25 dark:bg-purple-950/50",
            className,
          )}
        >
          {eyebrow && (
            <span className="w-full truncate text-[9px] font-bold uppercase tracking-wider text-purple-700/80 dark:text-amber-200/80">
              {eyebrow}
            </span>
          )}
          <div className="flex w-full min-w-0 items-center justify-between gap-1">
            <span className="min-w-0 truncate text-[11px] font-black leading-tight text-foreground">
              {ruleName}
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-purple-500/35 bg-purple-600/15 px-1.5 py-0.5 text-[9px] font-black text-purple-800 dark:border-amber-400/40 dark:bg-[#F5C542]/20 dark:text-[#F5C542]">
              <Eye className="h-2.5 w-2.5 shrink-0" />
              <span>{t("viewVisually")}</span>
            </span>
          </div>
        </button>
      ) : (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openPreview();
          }}
          aria-label={`${ruleName} — ${t("viewVisually")}`}
          aria-expanded={open}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border border-purple-500/35 bg-purple-600/15 px-2 py-0.5 text-[10px] font-black text-purple-800 transition active:scale-95 dark:border-amber-400/40 dark:bg-[#F5C542]/20 dark:text-[#F5C542]",
            className,
          )}
        >
          <LayoutGrid className="h-3 w-3 shrink-0" />
          <span>{t("viewVisually")}</span>
        </button>
      )}

      {open && (
        <BottomSheet
          open
          onClose={() => setOpen(false)}
          title={t("rulePreviewTitle")}
          subtitle={ruleName}
        >
          <div className="space-y-3">
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5">
              <p className="text-sm font-black text-amber-800 dark:text-[#F5C542]">{ruleName}</p>
              {description && (
                <p className="mt-1 text-xs leading-relaxed text-foreground/85">{description}</p>
              )}
            </div>

            <div className="space-y-2 rounded-2xl border border-border bg-surface-raised p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  {t("rulePatternSample")}
                </span>
                {samples.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setSampleIdx((i) => (i - 1 + samples.length) % samples.length);
                      }}
                      aria-label={t("previous")}
                      className="flex h-6 w-6 items-center justify-center rounded-lg border border-border bg-card text-foreground active:scale-95"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-8 text-center text-[10px] font-black tabular-nums text-muted-foreground">
                      {(sampleIdx % samples.length) + 1}/{samples.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setSampleIdx((i) => (i + 1) % samples.length);
                      }}
                      aria-label={t("next")}
                      className="flex h-6 w-6 items-center justify-center rounded-lg border border-border bg-card text-foreground active:scale-95"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {sample?.label && (
                <p className="text-center text-xs font-extrabold text-foreground">{sample.label}</p>
              )}

              <RulePatternPreviewGrid
                cells={sample?.cells ?? []}
                size="md"
                overlay={previewOverlay ? <CartelaPatternOverlaySvg overlay={previewOverlay} /> : undefined}
                className="mx-auto w-full max-w-[210px]"
              />
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

/** 5×5 B-I-N-G-O preview with the pattern's cells lit (FREE shown as ★). */
export function RulePatternPreviewGrid({
  cells,
  size = "sm",
  overlay,
  className,
}: {
  cells: readonly number[];
  size?: BoardSize;
  overlay?: React.ReactNode;
  className?: string;
}) {
  const active = new Set(cells);
  return (
    <BingoBoard
      className={className}
      cells={PREVIEW_CELLS}
      size={size}
      overlay={overlay}
      stateOf={(idx) => (active.has(idx) ? "hit" : idx === FREE_CELL_INDEX ? "free" : "plain")}
    />
  );
}

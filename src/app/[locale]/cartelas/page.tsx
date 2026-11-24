"use client";

import React, { useMemo, useState } from "react";
import { BookOpen, Palette, Search, Sparkles, Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/auth-context";
import { useBigGameCurrentQuery, useCurrentOperations } from "@/features/games";
import { evaluateCartelaRule } from "@/features/games/cartela-pattern-evaluator";
import { readPersistedMarks } from "@/features/games/hooks/use-arena-marks";
import {
  GAME_RULE_CATALOG,
  getLocalizedRuleName,
  type RuleCategoryFilter,
} from "@/features/games/patterns/game-rule-catalog";
import { CartelaCard, FREE_CELL_INDEX, useMyCartelas } from "@/features/cartelas";
import {
  DABBER_OPTIONS,
  getSelectedDabber,
  setSelectedDabber,
  type DabberOption,
} from "@/lib/theme/dabber-theme";
import { haptics } from "@/lib/telegram/haptics";
import { SubpageHeader } from "@/components/shared/telegram-back-button";

const CATEGORY_TABS: Array<{ id: RuleCategoryFilter; label: string }> = [
  { id: "all", label: "All Rules" },
  { id: "lines", label: "Lines" },
  { id: "shapes", label: "Shapes" },
  { id: "combos", label: "Combos" },
  { id: "houses", label: "Houses" },
];

export default function CartelasPage() {
  const t = useTranslations();
  const locale = useLocale();
  const { user, isAuthenticated, isLoading: isAuthLoading, openAuthModal } = useAuth();
  const { data: operations } = useCurrentOperations();
  const { data: bigGame } = useBigGameCurrentQuery();

  const activeSession =
    operations?.liveGame ||
    operations?.checkingGame ||
    operations?.registrationOpenGame ||
    bigGame?.session ||
    null;

  const { data: myCartelas = [], isLoading } = useMyCartelas(activeSession?.id);
  const activeRuleKey = activeSession?.gameRule?.key ?? activeSession?.ruleType ?? "ONE_LINE";
  const persistedMarks = useMemo(
    () => readPersistedMarks(activeSession ? `${user?.id ?? "guest"}:${activeSession.id}` : null),
    [activeSession, user?.id],
  );
  const [selectedDabber, setSelectedDabberState] = useState<DabberOption>(() =>
    getSelectedDabber(),
  );
  const [ruleSearch, setRuleSearch] = useState("");
  const [ruleCategory, setRuleCategory] = useState<RuleCategoryFilter>("all");
  const [variantIndexMap, setVariantIndexMap] = useState<Record<string, number>>({});

  const handleDabberSelect = (dabber: DabberOption) => {
    haptics.selection();
    setSelectedDabberState(dabber);
    setSelectedDabber(dabber.id);
    const okMsg = `${dabber.name} dabber activated!`;
    toast.success(okMsg);
  };

  const filteredRules = useMemo(() => {
    const query = ruleSearch.trim().toLowerCase();
    return GAME_RULE_CATALOG.filter((entry) => {
      if (ruleCategory !== "all" && entry.category !== ruleCategory) return false;
      if (!query) return true;
      const localized = getLocalizedRuleName(entry.key, locale).toLowerCase();
      return (
        entry.key.toLowerCase().includes(query) ||
        entry.names.en.toLowerCase().includes(query) ||
        localized.includes(query)
      );
    });
  }, [ruleCategory, ruleSearch, locale]);

  return (
    <div className="space-y-4 pb-24">
      {/* 1. Studio Header with Back Navigation */}
      <SubpageHeader
        title={`${t("cartelas")} Studio`}
        subtitle={`Active boards, dabber styles & ${GAME_RULE_CATALOG.length} winning rule guides`}
        fallbackHref="/settings"
        rightSlot={
          <Link
            href="/play"
            onClick={() => haptics.selection()}
            className="shrink-0 rounded-2xl bg-gradient-to-r from-purple-700 to-amber-500 px-3 py-1.5 text-xs font-black text-white shadow-md active:scale-95"
          >
            Live Arena →
          </Link>
        }
      />

      {/* 2. Dabber Customization Studio */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("dabberColor")}
            </h3>
          </div>
          <span className="text-[11px] font-bold text-amber-500">
            <span className={selectedDabber.twText}>{selectedDabber.name}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          {DABBER_OPTIONS.map((dabber) => {
            const isSelected = selectedDabber.id === dabber.id;
            return (
              <button
                key={dabber.id}
                type="button"
                onClick={() => handleDabberSelect(dabber)}
                className={`flex flex-1 flex-col items-center gap-1.5 rounded-2xl border p-2.5 transition active:scale-95 ${
                  isSelected
                    ? `${dabber.twBorder} bg-surface-raised shadow-md ring-2 ring-amber-400/40`
                    : "border-border bg-surface-raised hover:border-amber-500/40"
                }`}
              >
                <div
                  className={`h-6 w-6 rounded-full shadow-inner transition-transform ${dabber.twBg} ${
                    isSelected ? "scale-110 ring-2 ring-white/60" : "opacity-80"
                  }`}
                />
                <span className="text-[10px] font-bold text-foreground">
                  {dabber.name.split(" ")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. My Registered Cartelas in Current Game */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Ticket className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("registeredCartelas")} ({myCartelas.length})
            </h3>
          </div>
          {activeSession?.gameRule?.key && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300">
              {getLocalizedRuleName(
                activeSession.gameRule.key,
                locale,
                activeSession.gameRule.name,
              )}
            </span>
          )}
        </div>

        {isAuthLoading || isLoading ? (
          <div className="h-32 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        ) : !isAuthenticated ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-5 text-center space-y-2.5">
            <p className="text-xs font-bold text-foreground">
              Sign in to view your registered round cartelas
            </p>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              Sign In
            </button>
          </div>
        ) : myCartelas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-5 text-center space-y-2">
            <p className="text-xs font-bold text-foreground">
              {activeSession
                ? "No cartelas registered for this session yet"
                : "No active round right now"}
            </p>
            <Link
              href="/play"
              className="inline-block rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              Buy Cartelas in Arena
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 items-start gap-1.5">
            {myCartelas.map((c) => {
              const saved = persistedMarks[c.id] ?? [];
              const markedIndices = new Set<number>([FREE_CELL_INDEX, ...saved]);
              const evalResult = evaluateCartelaRule(c.id, markedIndices, activeRuleKey);
              return (
                <CartelaCard
                  key={c.id}
                  density="live"
                  cartelaNumber={c.cartelaNumber}
                  matrix={c.matrix}
                  markedIndices={markedIndices}
                  patternCells={new Set(evalResult.isClaimReady ? evalResult.completedPatternCells : [])}
                  oneAwayCells={new Set(evalResult.isOneAway ? evalResult.oneAwayCellIndices : [])}
                  isReady={evalResult.isClaimReady}
                  isOneAway={evalResult.isOneAway}
                  status={c.status}
                  isInteractive={false}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* 4. 40+ Official Game Rules & Interactive Pattern Explorer */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              Official Game Rules ({filteredRules.length})
            </h3>
          </div>
          <span className="flex items-center gap-1 text-[10px] font-bold text-amber-500">
            <Sparkles className="h-3 w-3" />
            <span>5×5 Blueprints</span>
          </span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={ruleSearch}
            onChange={(e) => setRuleSearch(e.target.value)}
            placeholder="Search rule (e.g. Big T, 4 squares, Half house)..."
            className="w-full rounded-xl border border-border bg-surface-raised py-2 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                haptics.selection();
                setRuleCategory(tab.id);
              }}
              className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                ruleCategory === tab.id
                  ? "bg-purple-700 text-white font-black dark:bg-amber-500 dark:text-slate-950"
                  : "border border-border bg-surface-raised text-muted-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Rules Grid */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {filteredRules.map((rule) => {
            const variantIdx = (variantIndexMap[rule.key] ?? 0) % rule.samples.length;
            const activeSample = rule.samples[variantIdx];
            const activeCells = new Set(activeSample.cells);
            const localizedName = getLocalizedRuleName(rule.key, locale);

            return (
              <div
                key={rule.key}
                className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3"
              >
                {/* Mini 5x5 Blueprint */}
                <div className="grid shrink-0 grid-cols-5 gap-0.5 rounded-xl border border-border bg-card p-1.5">
                  {Array.from({ length: 25 }, (_, cellIdx) => {
                    const hit = activeCells.has(cellIdx);
                    const isCenter = cellIdx === FREE_CELL_INDEX;
                    return (
                      <div
                        key={cellIdx}
                        className={`flex h-3 w-3 items-center justify-center rounded-[3px] text-[7px] font-black ${
                          hit
                            ? "bg-amber-500 text-slate-950"
                            : isCenter
                              ? "bg-emerald-500/30 text-emerald-500"
                              : "bg-surface-muted"
                        }`}
                      >
                        {isCenter ? "★" : ""}
                      </div>
                    );
                  })}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-extrabold leading-tight text-foreground">
                    {localizedName}
                  </p>
                  {locale !== "en" && (
                    <p className="truncate text-[10px] text-muted-foreground">
                      {rule.names.en}
                    </p>
                  )}

                  {rule.samples.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setVariantIndexMap((prev) => ({
                          ...prev,
                          [rule.key]: variantIdx + 1,
                        }));
                      }}
                      className="rounded-lg border border-border bg-card px-2 py-0.5 text-[9px] font-bold text-primary dark:text-gold"
                    >
                      {activeSample.label} ({variantIdx + 1}/{rule.samples.length}) ↻
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

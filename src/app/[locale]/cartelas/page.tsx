"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth";
import { useCurrentOperations } from "@/features/games";
import { useMyCartelas, CartelaCard } from "@/features/cartelas";
import {
  DABBER_OPTIONS,
  getSelectedDabber,
  setSelectedDabber,
  type DabberOption,
} from "@/lib/theme/dabber-theme";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

export default function CartelasPage() {
  const t = useTranslations();
  const { isAuthenticated, isLoading: isAuthLoading, openAuthModal } = useAuth();
  const { data: operations } = useCurrentOperations();

  const activeSession =
    operations?.liveGame ||
    operations?.checkingGame ||
    operations?.registrationOpenGame ||
    null;

  const { data: myCartelas = [], isLoading } = useMyCartelas(activeSession?.id);
  const [selectedDabber, setSelectedDabberState] = useState<DabberOption>(() => getSelectedDabber());

  const handleDabberSelect = (dabber: DabberOption) => {
    haptics.selection();
    setSelectedDabberState(dabber);
    setSelectedDabber(dabber.id);
    toast.success(`Dabber changed to ${dabber.name}!`);
  };

  const PATTERNS = [
    {
      id: "any_line",
      name: "Any Single Line",
      desc: "5 numbers in any horizontal row, vertical column, or diagonal line",
      matrix: [
        [1, 0, 0, 0, 0],
        [0, 1, 0, 0, 0],
        [0, 0, 1, 0, 0],
        [0, 0, 0, 1, 0],
        [0, 0, 0, 0, 1],
      ],
    },
    {
      id: "four_corners",
      name: "Four Corners",
      desc: "Mark all 4 corner numbers on the cartela",
      matrix: [
        [1, 0, 0, 0, 1],
        [0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0],
        [1, 0, 0, 0, 1],
      ],
    },
    {
      id: "full_house",
      name: "Full House (Blackout)",
      desc: "Mark all 24 numbers + center Free cell to win grand jackpot",
      matrix: [
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
        [1, 1, 1, 1, 1],
      ],
    },
  ];

  return (
    <div className="space-y-4 pb-24 pt-2">
      {/* 1. Header Banner */}
      <div className="flex items-center justify-between rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <div>
          <h2 className="text-base font-black text-foreground">🎟️ {t("cartelas")} Studio</h2>
          <p className="text-xs text-muted-foreground">
            Manage your cards, dabber style and pattern guide
          </p>
        </div>
        <Link
          href="/play"
          onClick={() => haptics.selection()}
          className="rounded-2xl bg-gradient-to-r from-purple-700 to-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-md active:scale-95"
        >
          Go to Live Game →
        </Link>
      </div>

      {/* 2. Dabber Customization Studio */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            🎨 {t("dabberColor")} Studio
          </h3>
          <span className="text-[11px] font-bold text-amber-500">
            Active: <span className={selectedDabber.twText}>{selectedDabber.name}</span>
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Pick your lucky marker style used across all live games and boards:
        </p>
        <div className="flex items-center justify-between gap-2 pt-1">
          {DABBER_OPTIONS.map((dabber) => {
            const isSelected = selectedDabber.id === dabber.id;
            return (
              <button
                key={dabber.id}
                type="button"
                onClick={() => handleDabberSelect(dabber)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 transition flex-1 active:scale-95 ${
                  isSelected
                    ? `${dabber.twBorder} bg-surface-raised shadow-md ring-2 ring-amber-400/50`
                    : "border-border bg-surface-raised hover:border-amber-500/30"
                }`}
              >
                <div
                  className={`h-7 w-7 rounded-full shadow-inner transition-transform ${dabber.twBg} ${
                    isSelected ? "scale-110 ring-2 ring-white/80" : "opacity-80"
                  }`}
                />
                <span className="text-[10px] font-bold text-foreground truncate max-w-[50px]">
                  {dabber.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. My Registered Cartelas for Current Round */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            📋 My Active Cartelas ({myCartelas.length})
          </h3>
          {activeSession && (
            <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
              Round #{activeSession.roundNumber || 1}
            </span>
          )}
        </div>

        {isAuthLoading ? (
          <div className="py-8 text-center text-xs text-muted-foreground animate-pulse">
            Checking cartela permissions...
          </div>
        ) : !isAuthenticated ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-amber-500/30 bg-amber-500/5 p-6 text-center space-y-2">
            <span className="text-3xl">🔑</span>
            <p className="text-xs font-bold text-foreground">Sign In to Register Cartelas</p>
            <p className="text-[11px] text-muted-foreground max-w-xs">
              Log in or register to buy cards, track your selections, and claim real cash payouts.
            </p>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("guest_prompt");
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-2xl bg-purple-700 dark:bg-amber-500 px-4 py-2 text-xs font-black text-white dark:text-slate-950 shadow-md active:scale-95 transition"
            >
              Sign In / Register
            </button>
          </div>
        ) : isLoading ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Loading your cartelas...
          </div>
        ) : myCartelas.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-raised p-6 text-center space-y-2">
            <span className="text-3xl">🎟️</span>
            <p className="text-xs font-bold text-foreground">No registered cartelas yet</p>
            <p className="text-[11px] text-muted-foreground max-w-xs">
              Join the live round to buy or pick cartela numbers before draw begins.
            </p>
            <Link
              href="/play"
              className="mt-2 inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md hover:bg-amber-400 active:scale-95"
            >
              Register in Live Game
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            {myCartelas.map((c) => (
              <CartelaCard
                key={c.id}
                cartelaNumber={c.cartelaNumber}
                matrix={c.matrix}
                markedIndices={new Set()}
                isInteractive={false}
              />
            ))}
          </div>
        )}
      </div>

      {/* 4. Winning Patterns Reference */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          ⭐ Winning Pattern Reference
        </h3>
        <p className="text-xs text-muted-foreground">
          Learn how each BINGO pattern is validated during active rounds:
        </p>

        <div className="space-y-3 pt-1">
          {PATTERNS.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3"
            >
              <div className="grid grid-cols-5 gap-0.5 w-16 h-16 shrink-0 bg-card p-1 rounded-xl border border-border">
                {p.matrix.flat().map((filled, idx) => (
                  <div
                    key={idx}
                    className={`rounded-sm transition-colors ${
                      filled
                        ? "bg-amber-500"
                        : idx === 12
                        ? "bg-amber-400/40"
                        : "bg-surface-muted"
                    }`}
                  />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-foreground">{p.name}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                  {p.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { BalanceCard } from "@/features/wallet";
import { GameLobbyCard, useCurrentOperations } from "@/features/games";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function LobbyPage() {
  const { data: operations, isLoading } = useCurrentOperations();
  const t = useTranslations();

  const activeSession =
    operations?.liveGame ||
    operations?.registrationOpenGame ||
    operations?.checkingGame ||
    null;

  return (
    <div className="space-y-4">
      {/* Balance Card */}
      <BalanceCard />

      {/* Active Game Section */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-slate-300">
            {t("activeGame")}
          </h2>
          {activeSession && (
            <span className="text-[11px] font-bold text-blue-400">
              Round #{activeSession.roundNumber || activeSession.gameNumber}
            </span>
          )}
        </div>
        <GameLobbyCard session={activeSession} isLoading={isLoading} />
      </div>

      {/* Upcoming Slots Section */}
      {operations?.nextSlots && operations.nextSlots.length > 0 && (
        <div className="pt-2">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            {t("upcomingGames")}
          </h3>
          <div className="space-y-2">
            {operations.nextSlots.map((slot) => (
              <div
                key={slot.id}
                className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-slate-900/60 p-3 backdrop-blur-md"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-xs font-bold text-slate-300">
                    #{slot.slotNumber}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Next Game</p>
                    <p className="text-[10px] text-slate-400">
                      Entry: <strong className="text-amber-400">{slot.entryFee} ETB</strong>
                    </p>
                  </div>
                </div>

                <Link
                  href="/cartelas"
                  className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-blue-400 hover:bg-slate-700 transition"
                >
                  Pre-order
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

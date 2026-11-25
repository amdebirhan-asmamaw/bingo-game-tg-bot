"use client";

import React from "react";
import { AuthModalMode } from "../../auth.types";
import { AccountBlockedAuthError } from "../../auth.api";
import { useAuth } from "../../use-auth";
import { useTma } from "@/lib/telegram/tma-provider";
import { useTelegramAuthMutation } from "../../auth.queries";
import { getReadableApiError } from "@/lib/http/api-client";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { Send, LogIn, UserPlus, Sparkles } from "lucide-react";

interface GuestPromptViewProps {
  onSuccess: () => void;
  onNavigate: (mode: AuthModalMode, ticket?: string) => void;
}

export function GuestPromptView({ onSuccess, onNavigate }: GuestPromptViewProps) {
  const { isTma, initData } = useTma();
  const { reportAccountBlocked } = useAuth();
  const telegramAuthMutation = useTelegramAuthMutation();

  const handleTelegramAuth = async () => {
    try {
      haptics.impact("medium");
      const res = await telegramAuthMutation.mutateAsync(initData);
      if (res.status === "authenticated") {
        haptics.notification("success");
        const bonusNote =
          res.welcomeBonusCartelasAwarded && res.welcomeBonusCartelasAwarded > 0
            ? ` 🎉 +${res.welcomeBonusCartelasAwarded} Bonus Cartelas!`
            : "";
        toast.success(`Connected with Telegram!${bonusNote}`);
        onSuccess();
      } else if (res.status === "needs_phone") {
        onNavigate("link_phone", res.ticket);
      }
    } catch (err: unknown) {
      haptics.notification("error");
      if (err instanceof AccountBlockedAuthError) {
        reportAccountBlocked(err.reason);
        return;
      }
      toast.error(getReadableApiError(err, "Failed to connect Telegram"));
    }
  };

  return (
    <div className="space-y-5 text-center">
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-tr from-purple-700 via-indigo-600 to-amber-500 shadow-xl shadow-purple-900/30 text-3xl">
        <span>🎟️</span>
        <span className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950 text-xs shadow">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
      </div>

      <div>
        <h2 className="text-xl font-black tracking-tight text-foreground">
          Join Friends Bingo to Play
        </h2>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed px-2">
          Sign in or create an account to reserve lucky cartelas, play live draws, and withdraw real cash prizes.
        </p>
      </div>

      <div className="space-y-2.5 pt-1">
        {isTma && (
          <button
            type="button"
            disabled={telegramAuthMutation.isPending}
            onClick={handleTelegramAuth}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-sky-500 py-3.5 text-sm font-black text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-400 active:scale-95 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {telegramAuthMutation.isPending ? "Connecting Telegram..." : "Fast Connect with Telegram"}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onNavigate("login");
          }}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg shadow-purple-900/25 transition-all hover:bg-purple-600 active:scale-95 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
        >
          <LogIn className="h-4 w-4" />
          Sign In with Phone
        </button>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onNavigate("register");
          }}
          className="w-full flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface-raised py-3.5 text-sm font-bold text-foreground hover:bg-card active:scale-95 transition-all"
        >
          <UserPlus className="h-4 w-4" />
          Create New Account
        </button>
      </div>
    </div>
  );
}

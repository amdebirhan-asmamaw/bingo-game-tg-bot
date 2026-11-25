"use client";

import React from "react";
import { Link2, Unlink, Send } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { useUnlinkTelegramMutation } from "@/features/auth/auth.queries";
import { useTma } from "@/lib/telegram/tma-provider";
import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";

export function TelegramLinkCard() {
  const { user, logout, openAuthModal } = useAuth();
  const { user: tgUser } = useTma();
  const unlinkMutation = useUnlinkTelegramMutation();

  const isLinked = Boolean(user?.telegramId);
  const initData = typeof window !== "undefined" ? getTelegramInitData() : "";

  const handleLinkInfo = async () => {
    haptics.selection();
    if (!initData) {
      const noInitMsg = "Open Friends Bingo inside Telegram and sign in via Telegram to link your phone account.";
      toast.info(noInitMsg);
      return;
    }
    // Backend POST /auth/telegram/link validates Telegram Login Widget HMAC hashes
    // rather than WebApp initData signatures; phone-registered accounts link cleanly
    // through the Telegram Mini App phone-challenge sign-in flow.
    await logout();
    openAuthModal("guest_prompt");
  };

  const handleUnlink = async () => {
    haptics.selection();
    if (!user?.hasPassword) {
      const needPwMsg = "Set an account password first before unlinking Telegram.";
      toast.warning(needPwMsg);
      return;
    }

    try {
      await unlinkMutation.mutateAsync();
      haptics.notification("success");
      const okMsg = "Telegram account unlinked.";
      toast.success(okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to unlink Telegram";
      toast.error(errMsg);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-surface-raised p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isLinked ? "bg-sky-500/15 text-sky-500" : "bg-card text-muted-foreground border border-border"
            }`}
          >
            <Send className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-foreground">
              {isLinked ? "Telegram Linked" : "Link Telegram Account"}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              {isLinked
                ? user?.telegramUsername || tgUser?.username
                  ? `@${user?.telegramUsername || tgUser?.username}`
                  : `ID: ${user?.telegramId}`
                : "Connect Telegram for one-tap Mini App sign-in"}
            </p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${
            isLinked
              ? "bg-emerald-500/15 text-emerald-500"
              : "bg-amber-500/15 text-amber-500"
          }`}
        >
          {isLinked ? "Connected" : "Not Linked"}
        </span>
      </div>

      {isLinked ? (
        <button
          type="button"
          onClick={() => void handleUnlink()}
          disabled={unlinkMutation.isPending}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-[11px] font-bold text-rose-500 hover:bg-rose-500/15 disabled:opacity-60"
        >
          <Unlink className="h-3.5 w-3.5" />
          <span>{unlinkMutation.isPending ? "Unlinking..." : "Unlink Telegram"}</span>
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            To link a phone-registered account inside Telegram, sign out and continue with Telegram phone verification.
          </p>
          <button
            type="button"
            onClick={() => void handleLinkInfo()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 py-2 text-[11px] font-extrabold text-sky-600 dark:text-sky-300 hover:bg-sky-500/20"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Sign In via Telegram to Link</span>
          </button>
        </div>
      )}
    </div>
  );
}

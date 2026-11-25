"use client";

import React from "react";
import { Link2, Unlink, Send } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import {
  useStartTelegramLinkChallengeMutation,
  useUnlinkTelegramMutation,
} from "@/features/auth/auth.queries";
import { getReadableApiError } from "@/lib/http/api-client";
import { useTma } from "@/lib/telegram/tma-provider";
import { haptics } from "@/lib/telegram/haptics";

export function TelegramLinkCard() {
  const { user, openAuthModal } = useAuth();
  const { user: tgUser, initData } = useTma();
  const linkChallengeMutation = useStartTelegramLinkChallengeMutation();
  const unlinkMutation = useUnlinkTelegramMutation();

  const isLinked = Boolean(user?.telegramId);

  const handleLink = async () => {
    haptics.selection();
    if (!initData) {
      const infoMsg = "Open Friends Bingo inside Telegram to link your Telegram account.";
      toast.info(infoMsg);
      return;
    }

    try {
      const result = await linkChallengeMutation.mutateAsync(initData);
      if (result.status === "already_linked") {
        haptics.notification("success");
        const okMsg = "Telegram account is already linked!";
        toast.success(okMsg);
        return;
      }
      // Open phone OTP verification modal pre-filled with the current user's phone number;
      // backend `POST /auth/telegram/complete` links `telegramId` to the existing phone account.
      haptics.selection();
      openAuthModal("link_phone", result.ticket, user?.phoneNumber ?? null);
    } catch (err) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to link Telegram account"));
    }
  };

  const handleUnlink = async () => {
    haptics.selection();
    if (!user?.hasPassword) {
      const warnMsg = "Set an account password first before unlinking Telegram.";
      toast.warning(warnMsg);
      return;
    }

    try {
      await unlinkMutation.mutateAsync();
      haptics.notification("success");
      const okMsg = "Telegram account unlinked.";
      toast.success(okMsg);
    } catch (err) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to unlink Telegram"));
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
        <button
          type="button"
          onClick={() => void handleLink()}
          disabled={linkChallengeMutation.isPending}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 py-2 text-[11px] font-extrabold text-sky-600 dark:text-sky-300 hover:bg-sky-500/20 disabled:opacity-60"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{linkChallengeMutation.isPending ? "Verifying..." : "Connect Current Telegram"}</span>
        </button>
      )}
    </div>
  );
}

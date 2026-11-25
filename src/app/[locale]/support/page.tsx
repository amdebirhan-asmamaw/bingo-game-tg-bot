"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  MessageSquare,
  Send,
  Sparkles,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { useSupportConfigQuery } from "@/features/settings";
import { toTelegramHandleUrl, toTelHref } from "@/features/settings/settings.types";
import {
  type SupportCategory,
  useCreateSupportMessageMutation,
  useMarkSupportSeenMutation,
  useMySupportMessagesQuery,
  useSupportUnreadCountQuery,
} from "@/features/support";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";

const CATEGORIES: Array<{ id: SupportCategory; label: string }> = [
  { id: "FEEDBACK", label: "Feedback" },
  { id: "COMPLAINT", label: "Issue / Complaint" },
  { id: "ADVICE", label: "Suggestion" },
  { id: "OTHER", label: "Other" },
];

const FAQS = [
  {
    q: "How do Telebirr and CBE deposits verify?",
    a: "Send funds to the official merchant account shown in Wallet -> Deposit, paste your bank SMS or transaction reference, and our verifier checks and credits your wallet automatically.",
  },
  {
    q: "Why do I need my password to withdraw?",
    a: "Withdrawals require your account password plus server validation to protect your ETB balance against unauthorized transfers.",
  },
  {
    q: "What happens if multiple players hit BINGO on the same ball?",
    a: "Friends Bingo uses a verified Winner Window countdown. All valid claims submitted before the window closes share the round prize equally.",
  },
  {
    q: "How do Bonus Cartelas and Big Game Tickets work?",
    a: "Bonus Cartelas can be used for eligible regular rounds, while Big Game Tickets enter special high-prize rounds. Cashback rewards can grant free cartelas after qualifying rounds.",
  },
];

export default function SupportPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { data: supportConfig } = useSupportConfigQuery();
  const { data: messagesData, isLoading } = useMySupportMessagesQuery(1);
  const { data: unreadCount = 0 } = useSupportUnreadCountQuery();
  const createMutation = useCreateSupportMessageMutation();
  const markSeenMutation = useMarkSupportSeenMutation();

  const [category, setCategory] = useState<SupportCategory>("FEEDBACK");
  const [messageText, setMessageText] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    if (isAuthenticated && unreadCount > 0) {
      markSeenMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, unreadCount]);

  const handleOpenExternal = (url: string) => {
    haptics.selection();
    const webApp = getTelegramWebApp();
    if (webApp?.openTelegramLink && url.includes("t.me")) {
      webApp.openTelegramLink(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    haptics.selection();

    if (!isAuthenticated) {
      openAuthModal();
      return;
    }

    const trimmed = messageText.trim();
    if (trimmed.length < 5) {
      const shortMsg = "Please enter at least 5 characters describing your message.";
      toast.error(shortMsg);
      return;
    }

    try {
      await createMutation.mutateAsync({
        category,
        message: trimmed,
      });
      setMessageText("");
      haptics.notification("success");
      const sentMsg = "Message sent to house support!";
      toast.success(sentMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to send support message";
      toast.error(errMsg);
    }
  };

  const messages = messagesData?.items ?? [];

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("support")}
        subtitle="Direct house support desk & live replies"
        fallbackHref="/settings"
      />

      {/* Official Support Channels */}
      {supportConfig && (
        <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("officialChannels")}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {supportConfig.telegramUsername && (
              <button
                type="button"
                onClick={() =>
                  handleOpenExternal(toTelegramHandleUrl(supportConfig.telegramUsername))
                }
                className="flex items-center justify-between rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-3 text-left text-xs font-extrabold text-amber-600 dark:text-amber-300"
              >
                <span>{t("telegramSupport")} (@{supportConfig.telegramUsername})</span>
                <ExternalLink className="h-4 w-4 shrink-0" />
              </button>
            )}
            {supportConfig.phoneNumber1 && (
              <a
                href={toTelHref(supportConfig.phoneNumber1)}
                onClick={() => haptics.selection()}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised px-3.5 py-3 text-left text-xs font-bold text-foreground"
              >
                <span>{t("hotline")} 1 ({supportConfig.phoneNumber1})</span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            )}
            {supportConfig.phoneNumber2 && (
              <a
                href={toTelHref(supportConfig.phoneNumber2)}
                onClick={() => haptics.selection()}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised px-3.5 py-3 text-left text-xs font-bold text-foreground sm:col-span-2"
              >
                <span>{t("hotline")} 2 ({supportConfig.phoneNumber2})</span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* New Message Composer */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            {t("submitTicket")}
          </h2>
          {unreadCount > 0 && (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-500">
              {unreadCount} New Reply
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                haptics.selection();
                setCategory(cat.id);
              }}
              className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                category === cat.id
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : "border-border bg-surface-raised text-muted-foreground"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <textarea
          rows={4}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          maxLength={1000}
          placeholder="Describe your question, deposit ref, or feedback..."
          className="w-full rounded-2xl border border-border bg-surface-raised p-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-amber-500 focus:outline-none"
        />

        <button
          type="submit"
          disabled={createMutation.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-xs font-black text-slate-950 shadow-sm hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{createMutation.isPending ? t("sending") : t("sendToSupport")}</span>
        </button>
      </form>

      {/* Message History & Admin Replies */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary dark:text-gold" />
            <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("myTickets")}
            </h2>
          </div>
          {isAuthenticated && messages.length > 0 && (
            <button
              type="button"
              onClick={() => markSeenMutation.mutate()}
              className="text-[11px] font-bold text-primary dark:text-gold"
            >
              {t("markAllSeen")}
            </button>
          )}
        </div>

        {!isAuthenticated ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="text-xs font-bold text-foreground">
              Sign in to view your support history and replies
            </p>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              {t("signIn")}
            </button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-border bg-card"
              />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-center text-xs text-muted-foreground">
            You haven&apos;t sent any support messages yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {messages.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[10px] font-black uppercase text-muted-foreground">
                    {item.category}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      item.adminReply
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "bg-amber-500/15 text-amber-500"
                    }`}
                  >
                    {item.adminReply ? t("adminReply") : item.status}
                  </span>
                </div>

                <p className="text-xs text-foreground whitespace-pre-line">{item.message}</p>

                {item.adminReply && (
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Support Reply</span>
                    </div>
                    <p className="text-xs text-foreground whitespace-pre-line">
                      {item.adminReply}
                    </p>
                  </div>
                )}

                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick FAQ */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <HelpCircle className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h2 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            {t("frequentlyAskedQuestions")}
          </h2>
        </div>

        {FAQS.map((faq, idx) => (
          <div key={faq.q} className="px-4 py-3">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setOpenFaq(openFaq === idx ? null : idx);
              }}
              className="flex w-full items-center justify-between text-left text-xs font-extrabold text-foreground"
            >
              <span>{faq.q}</span>
              <span className="ml-2 text-muted-foreground">
                {openFaq === idx ? "−" : "+"}
              </span>
            </button>
            {openFaq === idx && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{faq.a}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

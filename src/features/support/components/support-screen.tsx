"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { HelpCircle, Loader2, MessageSquare, Send, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { formatDateTime } from "@/lib/utils/relative-time";
import {
  useCreateSupportMessageMutation,
  useMarkSupportSeenMutation,
  useMySupportMessagesQuery,
  useSupportUnreadCountQuery,
} from "../support.queries";
import { collectUnreadReplyIds, isAdminStartedThread } from "../support-unread";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_MESSAGE_MAX_LENGTH,
  type SupportCategory,
  type SupportMessage,
} from "../support.types";
import { SupportContactLinks } from "./support-contact-links";

const CATEGORY_KEYS: Record<SupportCategory, string> = {
  FEEDBACK: "supportCategoryFeedback",
  COMPLAINT: "supportCategoryComplaint",
  ADVICE: "supportCategoryAdvice",
  OTHER: "supportCategoryOther",
};

const STATUS_STYLES: Record<string, { key: string; className: string }> = {
  OPEN: { key: "supportStatusOpen", className: "bg-amber-500/15 text-amber-600 dark:text-amber-300" },
  REPLIED: { key: "supportStatusReplied", className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  CLOSED: { key: "supportStatusClosed", className: "bg-surface-raised text-muted-foreground" },
};

const FAQ_COUNT = 4;
const cardClass = "rounded-3xl border border-border bg-card p-4 shadow-sm";

function MessageThread({ item, isNew, locale }: { item: SupportMessage; isNew: boolean; locale: string }) {
  const t = useTranslations("messagesFlow");
  const status = STATUS_STYLES[item.status] ?? STATUS_STYLES.OPEN;
  const category = CATEGORY_KEYS[item.category as SupportCategory];
  const adminOnly = isAdminStartedThread(item);

  return (
    <li
      className={cn(
        "space-y-2 rounded-2xl border bg-card p-3.5 shadow-sm",
        isNew ? "border-emerald-500/50 ring-1 ring-emerald-500/30" : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <span className="truncate">
          {category ? t(category) : item.category} · {formatDateTime(item.createdAt, locale)}
        </span>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 font-black", status.className)}>
          {t(status.key)}
        </span>
      </div>

      {!adminOnly ? (
        <div className="ml-8 rounded-2xl rounded-tr-sm bg-amber-500/10 px-3 py-2">
          <p className="text-[10px] font-black text-amber-700 dark:text-amber-300">{t("supportYouLabel")}</p>
          <p className="whitespace-pre-line break-words text-xs text-foreground">{item.message}</p>
        </div>
      ) : null}

      {item.adminReply ? (
        <div className="mr-8 rounded-2xl rounded-tl-sm border border-emerald-500/25 bg-emerald-500/10 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-black text-emerald-700 dark:text-emerald-400">
              {t("supportAdminName")}
            </p>
            {isNew ? (
              <span className="rounded-full bg-emerald-500 px-1.5 text-[9px] font-black text-white">
                {t("supportNewBadge")}
              </span>
            ) : null}
          </div>
          <p className="whitespace-pre-line break-words text-xs text-foreground">{item.adminReply}</p>
          {item.repliedAt ? (
            <p className="mt-1 text-[10px] text-muted-foreground">{formatDateTime(item.repliedAt, locale)}</p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function SupportScreen() {
  const t = useTranslations("messagesFlow");
  const locale = useLocale();
  const { isAuthenticated, openAuthModal } = useAuth();
  const messagesQuery = useMySupportMessagesQuery();
  const { data: unreadCount = 0 } = useSupportUnreadCountQuery();
  const createMutation = useCreateSupportMessageMutation();
  const markSeenMutation = useMarkSupportSeenMutation();

  const [category, setCategory] = useState<SupportCategory>("FEEDBACK");
  const [messageText, setMessageText] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  // Replies that were unread when they arrived stay highlighted for this visit, after mark-seen.
  const [highlightedIds, setHighlightedIds] = useState<ReadonlySet<string>>(() => new Set());

  const messages = useMemo(
    () => messagesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [messagesQuery.data],
  );
  const unreadIds = useMemo(() => collectUnreadReplyIds(messages), [messages]);

  // Derived state: remember every reply seen as unread during this visit (React's
  // "adjust state while rendering" pattern), so highlights survive mark-seen refetches.
  if ([...unreadIds].some((id) => !highlightedIds.has(id))) {
    setHighlightedIds(new Set([...highlightedIds, ...unreadIds]));
  }

  // Opening the support screen marks replies as seen (badge clears), like mobile.
  const { mutate: markSeen } = markSeenMutation;
  useEffect(() => {
    if (!isAuthenticated || !messagesQuery.data) return;
    if (unreadIds.size > 0 || unreadCount > 0) markSeen();
  }, [isAuthenticated, messagesQuery.data, unreadIds, unreadCount, markSeen]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    haptics.selection();
    if (!isAuthenticated) {
      openAuthModal();
      return;
    }
    const trimmed = messageText.trim();
    if (!trimmed) return;
    try {
      await createMutation.mutateAsync({ category, message: trimmed });
      setMessageText("");
      haptics.notification("success");
      toast.success(t("supportMessageSent"));
    } catch (err) {
      haptics.notification("error");
      const errMsg = err instanceof Error && err.message ? err.message : t("supportMessageSendFailed");
      toast.error(errMsg);
    }
  };

  const total = messagesQuery.data?.pages[0]?.pagination.total ?? messages.length;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader title={t("supportFeedbackHubTitle")} fallbackHref="/settings" />

      <section className={cn(cardClass, "space-y-3")}>
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            {t("supportContactTitle")}
          </h2>
        </div>
        <SupportContactLinks />
      </section>

      <form onSubmit={handleSubmit} className={cn(cardClass, "space-y-3")}>
        <div className="space-y-0.5">
          <h2 className="text-xs font-black uppercase tracking-wider text-foreground">
            {t("supportSendFeedbackTitle")}
          </h2>
          <p className="text-[11px] text-muted-foreground">{t("supportSendFeedbackSubtitle")}</p>
        </div>

        <div role="radiogroup" aria-label={t("supportCategoryLabel")} className="flex flex-wrap gap-1.5">
          {SUPPORT_CATEGORIES.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={category === id}
              onClick={() => {
                haptics.selection();
                setCategory(id);
              }}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors",
                category === id
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-border bg-surface-raised text-muted-foreground",
              )}
            >
              {t(CATEGORY_KEYS[id])}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="support-message" className="sr-only">
            {t("supportMessageLabel")}
          </label>
          <textarea
            id="support-message"
            rows={5}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            maxLength={SUPPORT_MESSAGE_MAX_LENGTH}
            placeholder={t("supportMessageHint")}
            className="w-full resize-none rounded-2xl border border-border bg-surface-raised p-3 text-xs text-foreground placeholder:text-muted-foreground focus:border-amber-500 focus:outline-none"
          />
          <p className="text-right text-[10px] tabular-nums text-muted-foreground">
            {messageText.length}/{SUPPORT_MESSAGE_MAX_LENGTH}
          </p>
        </div>

        <button
          type="submit"
          disabled={createMutation.isPending || (isAuthenticated && !messageText.trim())}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-xs font-black text-slate-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60"
        >
          {createMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{isAuthenticated ? t("supportSendButton") : t("supportSignInToSend")}</span>
        </button>
      </form>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <h2 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("supportMyFeedbackTitle")}
            </h2>
          </div>
          {isAuthenticated && total > 0 ? (
            <span className="text-[11px] font-semibold text-muted-foreground">
              {t("supportMyFeedbackCount", { count: total })}
            </span>
          ) : null}
        </div>

        {!isAuthenticated ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="text-xs font-bold text-foreground">{t("supportSignInToView")}</p>
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="mt-3 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              {t("supportSignIn")}
            </button>
          </div>
        ) : messagesQuery.isLoading ? (
          <div className="space-y-2" aria-hidden="true">
            {[1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl border border-border bg-card" />
            ))}
          </div>
        ) : messagesQuery.isError ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-center text-xs text-muted-foreground">
            <p>{t("supportLoadError")}</p>
            <button
              type="button"
              onClick={() => void messagesQuery.refetch()}
              className="mt-2 font-black text-primary underline dark:text-gold"
            >
              {t("retry")}
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-center text-xs text-muted-foreground">
            {t("supportMyFeedbackEmpty")}
          </div>
        ) : (
          <>
            <ul className="space-y-2.5">
              {messages.map((item) => (
                <MessageThread key={item.id} item={item} isNew={highlightedIds.has(item.id)} locale={locale} />
              ))}
            </ul>
            {messagesQuery.hasNextPage ? (
              <button
                type="button"
                disabled={messagesQuery.isFetchingNextPage}
                onClick={() => void messagesQuery.fetchNextPage()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card py-2.5 text-xs font-black text-foreground disabled:opacity-60"
              >
                {messagesQuery.isFetchingNextPage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                {t("historyLoadMore")}
              </button>
            ) : null}
          </>
        )}
      </section>

      <section className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <HelpCircle className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
          <h2 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            {t("supportFaqTitle")}
          </h2>
        </div>
        {Array.from({ length: FAQ_COUNT }, (_, idx) => (
          <div key={idx} className="px-4 py-3">
            <button
              type="button"
              aria-expanded={openFaq === idx}
              onClick={() => {
                haptics.selection();
                setOpenFaq(openFaq === idx ? null : idx);
              }}
              className="flex w-full items-center justify-between text-left text-xs font-extrabold text-foreground"
            >
              <span>{t(`supportFaq${idx + 1}Q`)}</span>
              <span className="ml-2 text-muted-foreground" aria-hidden="true">
                {openFaq === idx ? "−" : "+"}
              </span>
            </button>
            {openFaq === idx ? (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{t(`supportFaq${idx + 1}A`)}</p>
            ) : null}
          </div>
        ))}
      </section>
    </div>
  );
}

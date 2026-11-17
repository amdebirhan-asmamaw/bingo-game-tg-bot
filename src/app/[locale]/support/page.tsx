"use client";

import React, { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton, getTelegramWebApp } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

interface FeedbackItem {
  id: string;
  category: string;
  message: string;
  createdAt: string;
  adminReply?: string;
  adminRepliedAt?: string;
  isRead?: boolean;
}

const FAQS = [
  {
    q: "How does Friends Bingo work?",
    a: "Select your cartelas before a game round begins. Balls are drawn every few seconds in real-time. Match lines (horizontal, vertical, diagonal) or full house patterns according to the active game rule and hit BINGO to claim!",
  },
  {
    q: "How do I deposit via Telebirr or CBE?",
    a: "Go to Wallet -> Deposit. Transfer funds to our verified Telebirr or CBE merchant account. Then paste your confirmation SMS receipt in the Smart SMS section to be credited instantly.",
  },
  {
    q: "When will my withdrawal arrive?",
    a: "Withdrawals to Telebirr and CBE Bank accounts are processed 24/7, typically arriving within 5 to 30 minutes.",
  },
  {
    q: "What is Auto-Mark?",
    a: "Auto-Mark automatically marks called numbers on your active cartelas so you never miss a number, even with spotty connectivity. It is available to verified VIP players.",
  },
];

export default function SupportPage() {
  const router = useRouter();

  useTelegramBackButton(() => {
    router.replace("/");
  }, true);

  const [activeTab, setActiveTab] = useState<"help" | "feedback" | "faq">("help");
  const [category, setCategory] = useState("DEPOSIT_ISSUE");
  const [message, setMessage] = useState("");
  const [reference, setReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Stored user feedback threads
  const [feedbackThreads, setFeedbackThreads] = useState<FeedbackItem[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("fb_support_feedback");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleOpenTelegramSupport = () => {
    haptics.selection();
    const webApp = getTelegramWebApp();
    const supportUrl = "https://t.me/FriendsBingoSupport";
    if (webApp?.openTelegramLink) {
      webApp.openTelegramLink(supportUrl);
    } else {
      window.open(supportUrl, "_blank");
    }
  };

  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    setIsSubmitting(true);
    haptics.impact("medium");

    const newTicket: FeedbackItem = {
      id: crypto.randomUUID(),
      category,
      message: reference ? `[Ref: ${reference}] ${message}` : message,
      createdAt: new Date().toISOString(),
      adminReply: undefined,
    };

    const updated = [newTicket, ...feedbackThreads];
    setFeedbackThreads(updated);
    localStorage.setItem("fb_support_feedback", JSON.stringify(updated));

    setTimeout(() => {
      setIsSubmitting(false);
      setMessage("");
      setReference("");
      const successMsg = "Feedback submitted! Our agents will reply shortly.";
      toast.success(successMsg);
      setActiveTab("feedback");
    }, 600);
  };

  const unreadReplies = feedbackThreads.filter((t) => t.adminReply && !t.isRead).length;

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div>
        <h2 className="text-xl font-black text-foreground">Support & Help Center</h2>
        <p className="text-xs text-muted-foreground">24/7 live assistance and issue resolution</p>
      </div>

      {/* Direct Telegram Support Hero */}
      <div className="rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-700/15 text-2xl text-purple-700 dark:text-amber-400 border border-border">
            💬
          </div>
          <div>
            <h3 className="text-sm font-black text-foreground">Live Telegram Support</h3>
            <p className="text-xs text-muted-foreground">Chat with a dedicated human agent</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenTelegramSupport}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
        >
          <span>✈️</span>
          <span>OPEN @FriendsBingoSupport</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex rounded-xl border border-border bg-card p-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("help");
          }}
          className={`flex-1 rounded-lg py-1.5 transition ${
            activeTab === "help"
              ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Report Issue
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("feedback");
          }}
          className={`relative flex-1 rounded-lg py-1.5 transition ${
            activeTab === "feedback"
              ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>My Tickets</span>
          {unreadReplies > 0 && (
            <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] text-white">
              {unreadReplies}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setActiveTab("faq");
          }}
          className={`flex-1 rounded-lg py-1.5 transition ${
            activeTab === "faq"
              ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          FAQ
        </button>
      </div>

      {/* Tab 1: Submit Ticket */}
      {activeTab === "help" && (
        <form onSubmit={handleSendFeedback} className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div>
              <label className="text-xs font-bold text-foreground">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-xs text-foreground focus:border-purple-600 focus:outline-none"
              >
                <option value="DEPOSIT_ISSUE">Deposit Delay / Receipt Verification</option>
                <option value="WITHDRAWAL_ISSUE">Withdrawal Inquiry</option>
                <option value="GAME_DISPUTE">Game Round / Claim Dispute</option>
                <option value="BUG_REPORT">Technical Bug / Audio Issue</option>
                <option value="OTHER">General Feedback</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground">
                Transaction ID or Game # (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. FT24123... or Game #42"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-foreground">Detailed Message</label>
              <textarea
                rows={4}
                placeholder="Describe what happened..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised p-3 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3.5 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
          >
            {isSubmitting ? "SUBMITTING TICKET..." : "SEND SUPPORT TICKET"}
          </button>
        </form>
      )}

      {/* Tab 2: My Tickets & Admin Replies */}
      {activeTab === "feedback" && (
        <div className="space-y-3">
          {feedbackThreads.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
              <span className="text-3xl mb-2">📬</span>
              <p className="text-sm font-bold text-foreground">No Tickets Submitted</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Any issues you report will appear here with live admin replies.
              </p>
            </div>
          ) : (
            feedbackThreads.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-border bg-card p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-700 dark:text-amber-400 capitalize">
                    {item.category.replace("_", " ").toLowerCase()}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <p className="text-foreground">{item.message}</p>

                {item.adminReply ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 mt-2">
                    <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Staff Reply:</p>
                    <p className="text-foreground font-medium mt-0.5">{item.adminReply}</p>
                  </div>
                ) : (
                  <span className="inline-block rounded-full bg-surface-raised border border-border px-2 py-0.5 text-[9px] font-bold text-muted-foreground">
                    ⏳ Awaiting Agent Review
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: FAQ Accordion */}
      {activeTab === "faq" && (
        <div className="space-y-2">
          {FAQS.map((faq, idx) => (
            <details
              key={idx}
              className="group rounded-2xl border border-border bg-card p-3.5 text-xs [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex cursor-pointer items-center justify-between font-bold text-foreground">
                <span>{faq.q}</span>
                <span className="ml-2 text-muted-foreground transition group-open:rotate-180">▼</span>
              </summary>
              <p className="mt-2 text-muted-foreground leading-relaxed border-t border-border/80 pt-2">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

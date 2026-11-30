"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import { AUTH_ERROR, AuthFlowError, isTicketExpiredMessage } from "@/lib/auth/auth-errors";
import { haptics } from "@/lib/telegram/haptics";
import { canRequestTelegramContact, requestTelegramContact } from "@/lib/telegram/telegram-sdk";
import { useTelegramContactMutation } from "../../auth.queries";
import { useAuth, useAuthModal } from "../../use-auth";
import { showInteractiveBonusToast } from "../../welcome-bonus-feedback";

/** Waiting for the contact the user shared in the bot chat (older Telegram clients). */
const PENDING_RETRY_MS = 1_500;
const PENDING_MAX_ATTEMPTS = 8;

type ConnectState =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "waiting" }
  | { kind: "declined" }
  | { kind: "unsupported"; message: string }
  | { kind: "expired" }
  | { kind: "error"; message: string };

interface ConnectTelegramViewProps {
  ticket: string;
  /** When the ticket stops working (ISO). */
  expiresAt: string | null;
  onSuccess: () => void;
  onBackToSignIn?: () => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * First-time Telegram sign-in: the user shares their Telegram account's own phone
 * number through Telegram's consent dialog. Telegram verified that number, so there
 * is no phone typing and no SMS code. Only Ethio Telecom numbers are accepted.
 */
export function ConnectTelegramView({
  ticket,
  expiresAt,
  onSuccess,
  onBackToSignIn,
}: ConnectTelegramViewProps) {
  const t = useTranslations("telegramConnect");
  const { connectWithTelegram } = useAuth();
  const { isConnectingTelegram } = useAuthModal();
  const contactMutation = useTelegramContactMutation();
  const [state, setState] = useState<ConnectState>({ kind: "idle" });
  const contactSupported = canRequestTelegramContact();

  // The ticket is single-use and short-lived: offer a restart once it runs out.
  useEffect(() => {
    if (!expiresAt) return;
    const ms = new Date(expiresAt).getTime() - Date.now();
    if (!Number.isFinite(ms)) return;
    const id = setTimeout(() => setState({ kind: "expired" }), Math.max(0, ms));
    return () => clearTimeout(id);
  }, [expiresAt]);

  const finish = (result: Awaited<ReturnType<typeof contactMutation.mutateAsync>>) => {
    haptics.notification("success");
    showInteractiveBonusToast({
      userId: result.user.id,
      baseSuccessMessage: t("connected"),
      awarded: result.welcomeBonusCartelasAwarded,
      deniedReason: result.welcomeBonusDeniedReason,
    });
    onSuccess();
  };

  const handleFailure = (err: unknown) => {
    haptics.notification("error");
    if (err instanceof AuthFlowError) {
      if (err.code === AUTH_ERROR.PHONE_NOT_SUPPORTED) {
        setState({ kind: "unsupported", message: t("unsupportedNumber") });
        return;
      }
      if (err.code === AUTH_ERROR.TICKET_EXPIRED || isTicketExpiredMessage(err.message)) {
        setState({ kind: "expired" });
        return;
      }
      if (err.code === AUTH_ERROR.ROUTE_UNAVAILABLE) {
        setState({ kind: "error", message: t("routeUnavailable") });
        return;
      }
      if (err.code === AUTH_ERROR.UNAVAILABLE) {
        setState({ kind: "error", message: t("serverUnavailable") });
        return;
      }
    }
    const rawMsg = err instanceof Error ? err.message : "";
    if (/^Cannot (?:POST|GET) \//i.test(rawMsg)) {
      setState({ kind: "error", message: t("routeUnavailable") });
      return;
    }
    setState({ kind: "error", message: rawMsg || t("failed") });
  };

  /** Older clients: the contact reaches the server through the bot chat — poll briefly. */
  const completeFromBotChat = async () => {
    setState({ kind: "waiting" });
    for (let attempt = 0; attempt < PENDING_MAX_ATTEMPTS; attempt += 1) {
      await wait(PENDING_RETRY_MS);
      try {
        finish(await contactMutation.mutateAsync({ ticket }));
        return;
      } catch (err) {
        if (err instanceof AuthFlowError && err.code === AUTH_ERROR.CONTACT_PENDING) continue;
        handleFailure(err);
        return;
      }
    }
    setState({ kind: "error", message: t("notReceived") });
  };

  const handleShare = async () => {
    haptics.impact("medium");
    setState({ kind: "working" });
    const contact = await requestTelegramContact();
    if (!contact.shared) {
      haptics.notification("warning");
      setState({ kind: "declined" });
      return;
    }
    try {
      finish(await contactMutation.mutateAsync({ ticket, contactResponse: contact.response }));
    } catch (err) {
      if (err instanceof AuthFlowError && err.code === AUTH_ERROR.CONTACT_PENDING) {
        await completeFromBotChat();
        return;
      }
      handleFailure(err);
    }
  };

  /** New ticket (or sign-in, if the account got linked meanwhile). */
  const handleRestart = async () => {
    haptics.impact("medium");
    const outcome = await connectWithTelegram();
    if (outcome === "authenticated") onSuccess();
    else if (outcome === "needs_phone") setState({ kind: "idle" });
  };

  const busy = state.kind === "working" || state.kind === "waiting" || isConnectingTelegram;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-black tracking-tight text-foreground">{t("title")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("body")}</p>
      </div>

      {/* Compact highlights instead of heavy bullet wall */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          {t("pointNoSms")}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
          {t("pointEthioTelecom")}
        </span>
      </div>

      {state.kind === "expired" ? (
        <div className="space-y-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-center">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">{t("expired")}</p>
          <button
            type="button"
            disabled={busy}
            onClick={handleRestart}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-slate-950 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("restart")}
          </button>
        </div>
      ) : !contactSupported ? (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center text-xs font-medium text-amber-800 dark:text-amber-300">
          {t("updateTelegram")}
        </p>
      ) : (
        <div className="space-y-2.5">
          {state.kind === "declined" && (
            <p className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-center text-[11px] text-muted-foreground">
              {t("declined")}
            </p>
          )}
          {(state.kind === "unsupported" || state.kind === "error") && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-center text-[11px] font-semibold text-rose-700 dark:text-rose-300"
            >
              {state.message}
            </p>
          )}
          {state.kind === "waiting" && (
            <p className="text-center text-[11px] text-muted-foreground">{t("waiting")}</p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleShare}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 py-3.5 text-sm font-black text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-400 active:scale-[0.985] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
            {busy ? t("connecting") : state.kind === "idle" ? t("share") : t("tryAgain")}
          </button>
        </div>
      )}

      {onBackToSignIn && (
        <button
          type="button"
          disabled={busy}
          onClick={onBackToSignIn}
          className="flex w-full items-center justify-center rounded-2xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground transition hover:bg-card active:scale-[0.985] disabled:opacity-50"
        >
          {t("usePhoneInstead")}
        </button>
      )}
    </div>
  );
}

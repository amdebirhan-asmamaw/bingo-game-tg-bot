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
export function ConnectTelegramView({ ticket, expiresAt, onSuccess, onBackToSignIn }: ConnectTelegramViewProps) {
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
      if (err.code === AUTH_ERROR.UNAVAILABLE) {
        setState({ kind: "error", message: t("serverUnavailable") });
        return;
      }
    }
    setState({ kind: "error", message: err instanceof Error && err.message ? err.message : t("failed") });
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
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-black tracking-tight text-foreground">{t("title")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("body")}</p>
      </div>

      <ul className="space-y-1.5 rounded-2xl border border-border bg-surface-raised p-3 text-[11px] text-muted-foreground">
        <li className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          {t("pointNoSms")}
        </li>
        <li className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          {t("pointEthioTelecom")}
        </li>
        <li className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          {t("pointExisting")}
        </li>
      </ul>

      {state.kind === "expired" ? (
        <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{t("expired")}</p>
          <button
            type="button"
            disabled={busy}
            onClick={handleRestart}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t("restart")}
          </button>
        </div>
      ) : !contactSupported ? (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center text-xs font-medium text-amber-700 dark:text-amber-300">
          {t("updateTelegram")}
        </p>
      ) : (
        <>
          {state.kind === "declined" && (
            <p className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-center text-[11px] text-muted-foreground">
              {t("declined")}
            </p>
          )}
          {(state.kind === "unsupported" || state.kind === "error") && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-center text-[11px] font-semibold text-rose-700 dark:text-rose-300"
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
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 py-3.5 text-sm font-black text-white shadow-lg shadow-sky-500/25 transition-all hover:bg-sky-400 active:scale-95 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
            {busy ? t("connecting") : state.kind === "idle" ? t("share") : t("tryAgain")}
          </button>
        </>
      )}

      {onBackToSignIn && (
        <button
          type="button"
          disabled={busy}
          onClick={onBackToSignIn}
          className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {t("otherOptions")}
        </button>
      )}
    </div>
  );
}

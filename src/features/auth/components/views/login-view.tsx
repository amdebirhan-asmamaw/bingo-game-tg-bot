"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, Lock, Phone, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { isValidEthiopianPhone } from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { useTma } from "@/lib/telegram/tma-provider";
import { getAuthErrorMessage } from "../../auth-errors";
import { useLoginMutation } from "../../auth.queries";
import { AuthModalMode } from "../../auth.types";
import { useAuth, useAuthModal } from "../../use-auth";
import { AuthInput } from "../auth-input";

interface LoginViewProps {
  onSuccess: () => void;
  onNavigate: (mode: AuthModalMode, ticket?: string) => void;
}

const CACHED_TICKET_MIN_REMAINING_MS = 30_000;

export function LoginView({ onSuccess, onNavigate }: LoginViewProps) {
  const tAuthModal = useTranslations("authModal");
  const tConnect = useTranslations("telegramConnect");
  const { initData, isTma } = useTma();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const loginMutation = useLoginMutation();
  const { connectWithTelegram } = useAuth();
  const { isConnectingTelegram, pendingPhoneTicket, pendingPhoneExpiresAt } = useAuthModal();

  const validate = () => {
    let isValid = true;
    if (!phoneNumber.trim()) {
      setPhoneError(tAuthModal("phoneRequired"));
      isValid = false;
    } else if (!isValidEthiopianPhone(phoneNumber)) {
      setPhoneError(tAuthModal("phoneInvalid"));
      isValid = false;
    } else {
      setPhoneError(null);
    }

    if (!password) {
      setPasswordError(tAuthModal("passwordRequired"));
      isValid = false;
    } else if (password.length < 6) {
      setPasswordError(tAuthModal("passwordMinLength"));
      isValid = false;
    } else {
      setPasswordError(null);
    }

    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      haptics.notification("error");
      return;
    }

    try {
      haptics.impact("medium");
      await loginMutation.mutateAsync({
        phoneNumber,
        password,
      });
      haptics.notification("success");
      toast.success(tAuthModal("signInSuccess"));
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, tAuthModal("signInFailed"));
      toast.error(msg);
    }
  };

  // Reuse an active pending ticket when available, otherwise run /telegram/start.
  const handleTelegramAuth = async () => {
    if (!initData) {
      toast.info(tConnect("openInTelegram"));
      return;
    }
    haptics.impact("medium");
    if (
      pendingPhoneTicket &&
      (!pendingPhoneExpiresAt ||
        new Date(pendingPhoneExpiresAt).getTime() - Date.now() >
          CACHED_TICKET_MIN_REMAINING_MS)
    ) {
      onNavigate("link_phone", pendingPhoneTicket);
      return;
    }

    const outcome = await connectWithTelegram();
    if (outcome === "authenticated") {
      haptics.notification("success");
      onSuccess();
    } else if (outcome === "failed" || outcome === "blocked") {
      haptics.notification("error");
    }
  };

  const isSubmitting = loginMutation.isPending || isConnectingTelegram;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black tracking-tight text-foreground">
          {tAuthModal("signInTitle")}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {tAuthModal("signInSubtitle")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AuthInput
          label={tAuthModal("phoneLabel")}
          type="tel"
          inputMode="tel"
          placeholder={tAuthModal("phonePlaceholder")}
          value={phoneNumber}
          onChange={(e) => {
            setPhoneNumber(e.target.value);
            if (phoneError) setPhoneError(null);
          }}
          error={phoneError || undefined}
          icon={<Phone className="h-4 w-4" />}
          disabled={isSubmitting}
          autoComplete="tel"
          autoFocus
        />

        <AuthInput
          label={tAuthModal("passwordLabel")}
          isPassword
          placeholder={tAuthModal("passwordPlaceholder")}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
          }}
          error={passwordError || undefined}
          icon={<Lock className="h-4 w-4" />}
          disabled={isSubmitting}
          autoComplete="current-password"
          labelRight={
            <button
              type="button"
              onClick={() => onNavigate("forgot_password")}
              className="text-[11px] font-bold text-[#4C1D95] transition hover:underline dark:text-[#F5C542]"
            >
              {tAuthModal("forgotPasswordLink")}
            </button>
          }
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] py-3.5 text-sm font-black text-white shadow-lg shadow-[#4C1D95]/20 transition-all hover:bg-[#5B21B6] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5C542] dark:text-[#160B29] dark:shadow-[#F5C542]/15 dark:hover:bg-[#F7CF5C]"
        >
          {loginMutation.isPending ? tAuthModal("signingIn") : tAuthModal("signInButton")}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {/* Secondary options: Telegram quick connect & Create Account */}
      <div className="space-y-2.5 pt-1">
        {isTma && Boolean(initData) && (
          <>
            <div className="relative flex items-center justify-center py-0.5">
              <div className="w-full border-t border-border/75" />
              <span className="absolute bg-card px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {tAuthModal("orDivider")}
              </span>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleTelegramAuth}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-500/35 bg-sky-500/8 py-2.5 text-xs font-extrabold text-sky-700 transition-all hover:bg-sky-500/15 active:scale-[0.985] disabled:opacity-50 dark:text-sky-300"
            >
              <Send className="h-3.5 w-3.5" />
              {isConnectingTelegram
                ? tAuthModal("connectingTelegram")
                : tAuthModal("connectWithTelegram")}
            </button>
          </>
        )}

        <div className="flex flex-col items-center gap-2 pt-1 text-center">
          <div className="text-xs text-muted-foreground">
            {tAuthModal("noAccountPrompt")}{" "}
            <button
              type="button"
              onClick={() => onNavigate("register")}
              className="font-extrabold text-[#4C1D95] hover:underline dark:text-[#F5C542]"
            >
              {tAuthModal("createAccountAction")}
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>{tAuthModal("bonusBanner")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

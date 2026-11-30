"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Phone,
  Send,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  isValidEthioTelecomPhone,
  toLocalEthiopianPhone,
} from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { useTma } from "@/lib/telegram/tma-provider";
import { getAuthErrorMessage } from "../../auth-errors";
import { useRegisterMutation, useRequestRegisterOtpMutation } from "../../auth.queries";
import { AuthModalMode } from "../../auth.types";
import { useAuth, useAuthModal } from "../../use-auth";
import { showInteractiveBonusToast } from "../../welcome-bonus-feedback";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";

interface RegisterViewProps {
  onSuccess: () => void;
  onNavigate: (mode: AuthModalMode, ticket?: string) => void;
}

export function RegisterView({ onSuccess, onNavigate }: RegisterViewProps) {
  const tAuthModal = useTranslations("authModal");
  const tConnect = useTranslations("telegramConnect");
  const { isTma, initData } = useTma();
  const { connectWithTelegram } = useAuth();
  const { isConnectingTelegram, pendingPhoneTicket, pendingPhoneExpiresAt } = useAuthModal();

  const [step, setStep] = useState<"form" | "otp">("form");

  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");

  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const requestOtpMutation = useRequestRegisterOtpMutation();
  const registerMutation = useRegisterMutation();

  const validateStep1 = () => {
    let isValid = true;

    if (!fullName.trim()) {
      setNameError(tAuthModal("nameRequired"));
      isValid = false;
    } else if (fullName.trim().length < 3) {
      setNameError(tAuthModal("nameMinLength"));
      isValid = false;
    } else if (/\d/.test(fullName)) {
      setNameError(tAuthModal("nameNoDigits"));
      isValid = false;
    } else {
      setNameError(null);
    }

    if (!phoneNumber.trim()) {
      setPhoneError(tAuthModal("phoneRequired"));
      isValid = false;
    } else if (!isValidEthioTelecomPhone(phoneNumber)) {
      setPhoneError(tAuthModal("phoneEthioTelecomInvalid"));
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

    if (password !== confirmPassword) {
      setConfirmPasswordError(tAuthModal("passwordsMismatch"));
      isValid = false;
    } else {
      setConfirmPasswordError(null);
    }

    return isValid;
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) {
      haptics.notification("error");
      return;
    }

    try {
      haptics.impact("medium");
      const res = await requestOtpMutation.mutateAsync(phoneNumber);
      haptics.notification("success");
      toast.success(res.message || tAuthModal("otpSent"));
      setStep("otp");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, tAuthModal("otpSendFailed"));
      toast.error(msg);
    }
  };

  const handleResendOtp = async () => {
    try {
      await requestOtpMutation.mutateAsync(phoneNumber);
      toast.success(tAuthModal("otpResent"));
    } catch (err: unknown) {
      const msg = getAuthErrorMessage(err, tAuthModal("otpResendFailed"));
      toast.error(msg);
    }
  };

  const handleCompleteRegister = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otp.length < 4) {
      setOtpError(tAuthModal("otpRequired"));
      haptics.notification("error");
      return;
    }
    setOtpError(null);

    try {
      haptics.impact("medium");
      const res = await registerMutation.mutateAsync({
        fullName,
        phoneNumber,
        password,
        otp,
      });

      haptics.notification("success");
      showInteractiveBonusToast({
        userId: res.user.id,
        baseSuccessMessage: tAuthModal("registerSuccess"),
        awarded: res.welcomeBonusCartelasAwarded,
        deniedReason: res.welcomeBonusDeniedReason,
      });
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, tAuthModal("registerFailed"));
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const handleTelegramConnect = async () => {
    if (!initData) {
      toast.info(tConnect("openInTelegram"));
      return;
    }
    haptics.impact("medium");
    if (
      pendingPhoneTicket &&
      (!pendingPhoneExpiresAt ||
        new Date(pendingPhoneExpiresAt).getTime() - Date.now() > 30_000)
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

  const isSubmitting =
    requestOtpMutation.isPending || registerMutation.isPending || isConnectingTelegram;

  return (
    <div className="space-y-4">
      {step === "form" ? (
        <>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black tracking-tight text-foreground">
                {tAuthModal("createAccountTitle")}
              </h2>
              <span className="rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                {tAuthModal("stepOf", { step: 1, total: 2 })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {tAuthModal("createAccountSubtitle")}
            </p>
            <div className="flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{tAuthModal("bonusBanner")}</span>
            </div>
          </div>

          <form onSubmit={handleRequestOtp} className="space-y-3">
            <AuthInput
              label={tAuthModal("fullNameLabel")}
              type="text"
              placeholder={tAuthModal("fullNamePlaceholder")}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (nameError) setNameError(null);
              }}
              error={nameError || undefined}
              icon={<UserIcon className="h-4 w-4" />}
              disabled={isSubmitting}
              autoComplete="name"
              autoFocus
            />

            <AuthInput
              label={tAuthModal("phoneEthioLabel")}
              type="tel"
              inputMode="tel"
              placeholder={tAuthModal("phoneEthioPlaceholder")}
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                if (phoneError) setPhoneError(null);
              }}
              error={phoneError || undefined}
              icon={<Phone className="h-4 w-4" />}
              disabled={isSubmitting}
              autoComplete="tel"
            />

            <AuthInput
              label={tAuthModal("createPasswordLabel")}
              isPassword
              placeholder={tAuthModal("newPasswordPlaceholder")}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              error={passwordError || undefined}
              icon={<Lock className="h-4 w-4" />}
              disabled={isSubmitting}
              autoComplete="new-password"
            />

            <AuthInput
              label={tAuthModal("confirmPasswordLabel")}
              isPassword
              placeholder={tAuthModal("confirmPasswordPlaceholder")}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (confirmPasswordError) setConfirmPasswordError(null);
              }}
              error={confirmPasswordError || undefined}
              icon={<Lock className="h-4 w-4" />}
              disabled={isSubmitting}
              autoComplete="new-password"
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] py-3.5 text-sm font-black text-white shadow-lg shadow-[#4C1D95]/20 transition-all hover:bg-[#5B21B6] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5C542] dark:text-[#160B29] dark:hover:bg-[#F7CF5C]"
            >
              {requestOtpMutation.isPending
                ? tAuthModal("sendingCode")
                : tAuthModal("continueVerification")}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {isTma && Boolean(initData) && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleTelegramConnect}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-sky-500/35 bg-sky-500/8 py-2.5 text-xs font-extrabold text-sky-700 transition-all hover:bg-sky-500/15 active:scale-[0.985] disabled:opacity-50 dark:text-sky-300"
            >
              <Send className="h-3.5 w-3.5" />
              {isConnectingTelegram
                ? tAuthModal("connectingTelegram")
                : tAuthModal("connectWithTelegram")}
            </button>
          )}

          <div className="pt-1 text-center text-xs text-muted-foreground">
            {tAuthModal("hasAccountPrompt")}{" "}
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="font-extrabold text-[#4C1D95] hover:underline dark:text-[#F5C542]"
            >
              {tAuthModal("signInAction")}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleCompleteRegister} className="space-y-4">
          <div className="space-y-1.5 text-center">
            <span className="inline-block rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
              {tAuthModal("stepOf", { step: 2, total: 2 })}
            </span>
            <h2 className="text-lg font-black tracking-tight text-foreground">
              {tAuthModal("verifyPhoneTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {tAuthModal("verifyPhoneSubtitle", {
                phone: toLocalEthiopianPhone(phoneNumber),
              })}
            </p>
          </div>

          <div className="py-1">
            <OtpCodeInput
              value={otp}
              length={4}
              onChange={(val) => {
                setOtp(val);
                if (otpError) setOtpError(null);
              }}
              onComplete={() => handleCompleteRegister()}
              onResend={handleResendOtp}
              error={otpError || undefined}
              disabled={isSubmitting}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || otp.length < 4}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-900/20 transition-all hover:bg-emerald-500 active:scale-[0.985] disabled:opacity-50"
          >
            {registerMutation.isPending
              ? tAuthModal("verifyingCreating")
              : tAuthModal("completeRegistration")}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setStep("form")}
            className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tAuthModal("editDetails")}
          </button>
        </form>
      )}
    </div>
  );
}

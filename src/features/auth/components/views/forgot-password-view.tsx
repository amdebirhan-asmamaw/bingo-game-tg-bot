"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowRight, Lock, Phone } from "lucide-react";
import { toast } from "sonner";
import {
  isValidEthioTelecomPhone,
  toLocalEthiopianPhone,
} from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { getAuthErrorMessage } from "../../auth-errors";
import {
  useRequestPasswordResetOtpMutation,
  useResetPasswordMutation,
} from "../../auth.queries";
import { AuthModalMode } from "../../auth.types";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";

interface ForgotPasswordViewProps {
  onNavigate: (mode: AuthModalMode) => void;
}

export function ForgotPasswordView({ onNavigate }: ForgotPasswordViewProps) {
  const tAuthModal = useTranslations("authModal");
  const [step, setStep] = useState<"phone" | "reset">("phone");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);

  const requestResetOtpMutation = useRequestPasswordResetOtpMutation();
  const resetPasswordMutation = useResetPasswordMutation();

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim() || !isValidEthioTelecomPhone(phoneNumber)) {
      setPhoneError(tAuthModal("phoneEthioTelecomInvalid"));
      haptics.notification("error");
      return;
    }
    setPhoneError(null);

    try {
      haptics.impact("medium");
      const res = await requestResetOtpMutation.mutateAsync(phoneNumber);
      haptics.notification("success");
      toast.success(res.message || tAuthModal("resetCodeSent"));
      setStep("reset");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, tAuthModal("resetCodeFailed"));
      toast.error(msg);
    }
  };

  const handleResendOtp = async () => {
    try {
      await requestResetOtpMutation.mutateAsync(phoneNumber);
      toast.success(tAuthModal("otpResent"));
    } catch (err: unknown) {
      const msg = getAuthErrorMessage(err, tAuthModal("otpResendFailed"));
      toast.error(msg);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    let isValid = true;

    if (otp.length < 4) {
      setOtpError(tAuthModal("otpRequired"));
      isValid = false;
    } else {
      setOtpError(null);
    }

    if (!newPassword || newPassword.length < 6) {
      setPasswordError(tAuthModal("passwordMinLength"));
      isValid = false;
    } else {
      setPasswordError(null);
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordError(tAuthModal("passwordsMismatch"));
      isValid = false;
    } else {
      setConfirmPasswordError(null);
    }

    if (!isValid) {
      haptics.notification("error");
      return;
    }

    try {
      haptics.impact("medium");
      const res = await resetPasswordMutation.mutateAsync({
        phoneNumber,
        otp,
        newPassword,
      });

      haptics.notification("success");
      toast.success(res.message || tAuthModal("resetSuccess"));
      onNavigate("login");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, tAuthModal("resetFailed"));
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const isSubmitting = requestResetOtpMutation.isPending || resetPasswordMutation.isPending;

  return (
    <div className="space-y-4">
      {step === "phone" ? (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-black tracking-tight text-foreground">
                {tAuthModal("forgotTitle")}
              </h2>
              <span className="rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                {tAuthModal("stepOf", { step: 1, total: 2 })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {tAuthModal("forgotSubtitle")}
            </p>
          </div>

          <form onSubmit={handleRequestOtp} className="space-y-3.5">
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
              autoFocus
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] py-3.5 text-sm font-black text-white shadow-lg shadow-[#4C1D95]/20 transition-all hover:bg-[#5B21B6] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5C542] dark:text-[#160B29] dark:hover:bg-[#F7CF5C]"
            >
              {requestResetOtpMutation.isPending
                ? tAuthModal("sendingCode")
                : tAuthModal("sendResetCode")}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="text-xs font-extrabold text-[#4C1D95] hover:underline dark:text-[#F5C542]"
            >
              {tAuthModal("backToSignIn")}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <div className="space-y-1.5 text-center">
            <span className="inline-block rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
              {tAuthModal("stepOf", { step: 2, total: 2 })}
            </span>
            <h2 className="text-lg font-black tracking-tight text-foreground">
              {tAuthModal("newPasswordTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {tAuthModal("newPasswordSubtitle", {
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
              onResend={handleResendOtp}
              error={otpError || undefined}
              disabled={isSubmitting}
            />
          </div>

          <AuthInput
            label={tAuthModal("createPasswordLabel")}
            isPassword
            placeholder={tAuthModal("newPasswordPlaceholder")}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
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
            disabled={isSubmitting || otp.length < 4}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#4C1D95] py-3.5 text-sm font-black text-white shadow-lg shadow-[#4C1D95]/20 transition-all hover:bg-[#5B21B6] active:scale-[0.985] disabled:opacity-50 dark:bg-[#F5C542] dark:text-[#160B29] dark:hover:bg-[#F7CF5C]"
          >
            {resetPasswordMutation.isPending
              ? tAuthModal("resettingPassword")
              : tAuthModal("setNewPassword")}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setStep("phone")}
            className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tAuthModal("changePhoneNumber")}
          </button>
        </form>
      )}
    </div>
  );
}

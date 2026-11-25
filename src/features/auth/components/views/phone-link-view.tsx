"use client";

import React, { useState } from "react";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";
import {
  useRequestTelegramOtpMutation,
  useCompleteTelegramAuthMutation,
  useTelegramAuthMutation,
} from "../../auth.queries";
import { getAuthErrorMessage } from "../../auth-errors";
import { showInteractiveBonusToast } from "../../welcome-bonus-feedback";
import { useTma } from "@/lib/telegram/tma-provider";
import {
  INVALID_ETHIO_TELECOM_PHONE_MESSAGE,
  isValidEthioTelecomPhone,
  toLocalEthiopianPhone,
} from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { Phone, ArrowRight, ArrowLeft, ShieldCheck, RefreshCw } from "lucide-react";

interface PhoneLinkViewProps {
  ticket: string;
  onSuccess: () => void;
  onBackToSignIn?: () => void;
  onTicketRefreshed?: (ticket: string) => void;
}

export function PhoneLinkView({
  ticket,
  onSuccess,
  onBackToSignIn,
  onTicketRefreshed,
}: PhoneLinkViewProps) {
  const { initData } = useTma();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [otp, setOtp] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [ticketExpired, setTicketExpired] = useState(false);

  const requestOtpMutation = useRequestTelegramOtpMutation();
  const completeAuthMutation = useCompleteTelegramAuthMutation();
  const telegramAuthMutation = useTelegramAuthMutation();

  const handleRestartTelegramLink = async () => {
    if (!initData) {
      onBackToSignIn?.();
      return;
    }

    try {
      haptics.impact("medium");
      const res = await telegramAuthMutation.mutateAsync(initData);
      if (res.status === "authenticated") {
        haptics.notification("success");
        showInteractiveBonusToast({
          userId: res.user.id,
          baseSuccessMessage: "Connected with Telegram!",
          awarded: res.welcomeBonusCartelasAwarded,
          deniedReason: res.welcomeBonusDeniedReason,
        });
        onSuccess();
        return;
      }
      setTicketExpired(false);
      setOtp("");
      setOtpError(null);
      setPhoneError(null);
      onTicketRefreshed?.(res.ticket);
      const refreshedMsg = "Verification session refreshed. Send a new SMS code.";
      toast.info(refreshedMsg);
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, "Failed to restart Telegram verification");
      toast.error(msg);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim() || !isValidEthioTelecomPhone(phoneNumber)) {
      setPhoneError(INVALID_ETHIO_TELECOM_PHONE_MESSAGE);
      haptics.notification("error");
      return;
    }
    setPhoneError(null);

    try {
      haptics.impact("medium");
      const res = await requestOtpMutation.mutateAsync({
        ticket,
        phoneNumber,
      });
      haptics.notification("success");
      toast.success(res.message || "Verification code sent via SMS!");
      setStep("otp");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, "Failed to send SMS code");
      if (/ticket|expired/i.test(msg)) {
        setTicketExpired(true);
      }
      toast.error(msg);
    }
  };

  const handleResendOtp = async () => {
    try {
      await requestOtpMutation.mutateAsync({ ticket, phoneNumber });
      const resendMsg = "New code sent via SMS!";
      toast.success(resendMsg);
    } catch (err: unknown) {
      const msg = getAuthErrorMessage(err, "Failed to resend code");
      if (/ticket|expired/i.test(msg)) {
        setTicketExpired(true);
      }
      toast.error(msg);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otp.length < 4) {
      setOtpError("Please enter all 4 digits");
      haptics.notification("error");
      return;
    }
    setOtpError(null);

    try {
      haptics.impact("medium");
      const res = await completeAuthMutation.mutateAsync({
        ticket,
        phoneNumber,
        otp,
      });

      haptics.notification("success");
      showInteractiveBonusToast({
        userId: res.user.id,
        baseSuccessMessage: "Account linked successfully!",
        awarded: res.welcomeBonusCartelasAwarded,
        deniedReason: res.welcomeBonusDeniedReason,
      });
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, "Invalid OTP code");
      if (/ticket|expired/i.test(msg)) {
        setTicketExpired(true);
      }
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const isSubmitting =
    requestOtpMutation.isPending ||
    completeAuthMutation.isPending ||
    telegramAuthMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-700/10 text-purple-700 dark:bg-amber-500/10 dark:text-amber-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-black tracking-tight text-foreground">
          Link Phone Number
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {step === "phone"
            ? "Link your Ethiopian phone number to receive cash payouts and save your game stats."
            : `Enter the SMS code sent to ${toLocalEthiopianPhone(phoneNumber)}`}
        </p>
      </div>

      {ticketExpired && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center space-y-2">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            This phone-linking session expired. Refresh to continue linking your Telegram account.
          </p>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleRestartTelegramLink}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 active:scale-95 transition disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {initData ? "Restart Telegram Link" : "Back to Sign In Options"}
          </button>
        </div>
      )}

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="space-y-3.5">
          <AuthInput
            label="Ethiopian Phone Number"
            type="tel"
            placeholder="09XXXXXXXX or 07XXXXXXXX"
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
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg shadow-purple-900/25 transition-all hover:bg-purple-600 active:scale-95 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            {requestOtpMutation.isPending ? "Sending code..." : "Send Verification Code"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="py-1">
            <OtpCodeInput
              value={otp}
              length={4}
              onChange={(val) => {
                setOtp(val);
                if (otpError) setOtpError(null);
              }}
              onComplete={() => handleVerifyOtp()}
              onResend={handleResendOtp}
              error={otpError || undefined}
              disabled={isSubmitting}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || otp.length < 4}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-900/25 transition-all hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
          >
            {completeAuthMutation.isPending ? "Verifying..." : "Confirm & Continue"}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setStep("phone")}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Phone Number
          </button>
        </form>
      )}

      {onBackToSignIn && (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onBackToSignIn}
          className="w-full flex items-center justify-center gap-1.5 pt-1 text-xs font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          Back to Sign In Options
        </button>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";
import { useRequestTelegramOtpMutation, useCompleteTelegramAuthMutation } from "../../auth.queries";
import { AccountBlockedAuthError } from "../../auth.api";
import { useAuth } from "../../use-auth";
import { getReadableApiError } from "@/lib/http/api-client";
import {
  INVALID_PHONE_MESSAGE,
  isValidEthiopianPhone,
  toLocalEthiopianPhone,
} from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { Phone, ArrowRight, ArrowLeft, ShieldCheck } from "lucide-react";

interface PhoneLinkViewProps {
  ticket: string;
  initialPhone?: string | null;
  onSuccess: () => void;
}

export function PhoneLinkView({ ticket, initialPhone, onSuccess }: PhoneLinkViewProps) {
  const { reportAccountBlocked } = useAuth();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phoneNumber, setPhoneNumber] = useState(() =>
    initialPhone ? toLocalEthiopianPhone(initialPhone) : "",
  );
  const [otp, setOtp] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const requestOtpMutation = useRequestTelegramOtpMutation();
  const completeAuthMutation = useCompleteTelegramAuthMutation();

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim() || !isValidEthiopianPhone(phoneNumber)) {
      setPhoneError(INVALID_PHONE_MESSAGE);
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
      toast.error(getReadableApiError(err, "Failed to send SMS code"));
    }
  };

  const handleResendOtp = async () => {
    try {
      const res = await requestOtpMutation.mutateAsync({ ticket, phoneNumber });
      toast.success(res.message || "New code sent via SMS!");
    } catch (err: unknown) {
      toast.error(getReadableApiError(err, "Failed to resend code"));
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
      if (res.welcomeBonusCartelasAwarded && res.welcomeBonusCartelasAwarded > 0) {
        toast.success(
          `Account linked! 🎉 Awarded ${res.welcomeBonusCartelasAwarded} Free Cartelas!`,
        );
      } else {
        const linkedMsg = "Telegram account linked successfully!";
        toast.success(linkedMsg);
        if (res.welcomeBonusDeniedReason === "DEVICE_ALREADY_CLAIMED") {
          const deniedMsg = "Welcome bonus was already claimed on this device.";
          toast.info(deniedMsg);
        }
      }
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      if (err instanceof AccountBlockedAuthError) {
        reportAccountBlocked(err.reason);
        return;
      }
      const msg = getReadableApiError(err, "Invalid OTP code");
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const isSubmitting = requestOtpMutation.isPending || completeAuthMutation.isPending;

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
            ? "Verify your Ethio Telecom phone number via SMS to connect your Telegram account."
            : `Enter the 4-digit SMS code sent to ${toLocalEthiopianPhone(phoneNumber)}`}
        </p>
      </div>

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="space-y-3.5">
          <AuthInput
            label="Ethio Telecom Phone Number"
            type="tel"
            placeholder="09XXXXXXXX"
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
              resendCooldownSeconds={30}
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
            onClick={() => setStep("phone")}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Phone Number
          </button>
        </form>
      )}
    </div>
  );
}

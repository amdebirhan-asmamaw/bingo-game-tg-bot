"use client";

import React, { useState } from "react";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";
import { useRequestPasswordResetOtpMutation, useResetPasswordMutation } from "../../auth.queries";
import { getReadableApiError } from "@/lib/http/api-client";
import {
  INVALID_PHONE_MESSAGE,
  isValidEthiopianPhone,
  toLocalEthiopianPhone,
} from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { Phone, Lock, ArrowRight, ArrowLeft } from "lucide-react";
import { AuthModalMode } from "../../auth.types";

interface ForgotPasswordViewProps {
  onNavigate: (mode: AuthModalMode) => void;
}

export function ForgotPasswordView({ onNavigate }: ForgotPasswordViewProps) {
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
    if (!phoneNumber.trim() || !isValidEthiopianPhone(phoneNumber)) {
      setPhoneError(INVALID_PHONE_MESSAGE);
      haptics.notification("error");
      return;
    }
    setPhoneError(null);

    try {
      haptics.impact("medium");
      const res = await requestResetOtpMutation.mutateAsync(phoneNumber);
      haptics.notification("success");
      toast.success(res.message || "Password reset code sent via SMS!");
      setStep("reset");
    } catch (err: unknown) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to send password reset code"));
    }
  };

  const handleResendOtp = async () => {
    try {
      const res = await requestResetOtpMutation.mutateAsync(phoneNumber);
      toast.success(res.message || "New reset code sent via SMS!");
    } catch (err: unknown) {
      toast.error(getReadableApiError(err, "Failed to resend reset code"));
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    let isValid = true;

    if (otp.length < 4) {
      setOtpError("Please enter all 4 digits of the code");
      isValid = false;
    } else {
      setOtpError(null);
    }

    if (!newPassword || newPassword.length < 6) {
      setPasswordError("Password must be at least 6 characters");
      isValid = false;
    } else if (newPassword.length > 72) {
      setPasswordError("Password cannot exceed 72 characters");
      isValid = false;
    } else {
      setPasswordError(null);
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordError("Passwords do not match");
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
      toast.success(res.message || "Password reset successfully! Please sign in.");
      onNavigate("login");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getReadableApiError(err, "Failed to reset password. Check your OTP code.");
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const isSubmitting = requestResetOtpMutation.isPending || resetPasswordMutation.isPending;

  return (
    <div className="space-y-4">
      {step === "phone" ? (
        <>
          <div className="text-center">
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Reset Your Password
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter your registered Ethio Telecom number to receive a 4-digit SMS reset code
            </p>
          </div>

          <form onSubmit={handleRequestOtp} className="space-y-3.5">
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
              {requestResetOtpMutation.isPending ? "Sending code..." : "Send Reset Code"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="pt-2 text-center text-xs text-muted-foreground">
            Remember your password?{" "}
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="font-bold text-purple-700 hover:underline dark:text-amber-400"
            >
              Back to Sign In
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <div className="text-center">
            <h2 className="text-xl font-black tracking-tight text-foreground">
              New Password
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter the 4-digit SMS code sent to{" "}
              <strong className="text-foreground">{toLocalEthiopianPhone(phoneNumber)}</strong>
            </p>
          </div>

          <div className="py-1">
            <OtpCodeInput
              value={otp}
              length={4}
              resendCooldownSeconds={30}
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
            label="New Password"
            isPassword
            maxLength={72}
            placeholder="At least 6 characters"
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
            label="Confirm New Password"
            isPassword
            maxLength={72}
            placeholder="Re-enter new password"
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
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg shadow-purple-900/25 transition-all hover:bg-purple-600 active:scale-95 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            {resetPasswordMutation.isPending ? "Resetting..." : "Set New Password"}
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

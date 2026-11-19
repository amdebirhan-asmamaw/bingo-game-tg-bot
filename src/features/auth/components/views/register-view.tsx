"use client";

import React, { useState } from "react";
import { AuthInput } from "../auth-input";
import { OtpCodeInput } from "../otp-code-input";
import { useRequestRegisterOtpMutation, useRegisterMutation } from "../../auth.queries";
import { isValidEthiopianPhone, toLocalEthiopianPhone } from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { User as UserIcon, Phone, Lock, ArrowRight, ArrowLeft } from "lucide-react";
import { AuthModalMode } from "../../auth.types";

interface RegisterViewProps {
  onSuccess: () => void;
  onNavigate: (mode: AuthModalMode) => void;
}

export function RegisterView({ onSuccess, onNavigate }: RegisterViewProps) {
  const [step, setStep] = useState<"form" | "otp">("form");

  // Form fields
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");

  // Validation errors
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
      setNameError("Full name is required");
      isValid = false;
    } else if (fullName.trim().length < 3) {
      setNameError("Name must be at least 3 characters");
      isValid = false;
    } else if (/\d/.test(fullName)) {
      setNameError("Name cannot contain numbers");
      isValid = false;
    } else {
      setNameError(null);
    }

    if (!phoneNumber.trim()) {
      setPhoneError("Phone number is required");
      isValid = false;
    } else if (!isValidEthiopianPhone(phoneNumber)) {
      setPhoneError("Enter a valid Ethiopian phone (e.g. 09XXXXXXXX or 07XXXXXXXX)");
      isValid = false;
    } else {
      setPhoneError(null);
    }

    if (!password) {
      setPasswordError("Password is required");
      isValid = false;
    } else if (password.length < 8) {
      setPasswordError("Password must be at least 8 characters");
      isValid = false;
    } else {
      setPasswordError(null);
    }

    if (password !== confirmPassword) {
      setConfirmPasswordError("Passwords do not match");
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
      toast.success(res.message || "Verification code sent to your phone!");
      setStep("otp");
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to send SMS verification code";
      toast.error(msg);
    }
  };

  const handleResendOtp = async () => {
    try {
      await requestOtpMutation.mutateAsync(phoneNumber);
      const resendMsg = "New code sent via SMS!";
      toast.success(resendMsg);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to resend code";
      toast.error(msg);
    }
  };

  const handleCompleteRegister = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (otp.length < 4) {
      setOtpError("Please enter the 4-digit verification code");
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
      const bonusText = res.welcomeBonusCartelasAwarded
        ? ` 🎉 Awarded ${res.welcomeBonusCartelasAwarded} Free Cartelas!`
        : "";
      const successMsg = `Account registered!${bonusText}`;
      toast.success(successMsg);
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : null) ||
        "Registration failed. Invalid code or phone already registered.";
      setOtpError(msg);
      toast.error(msg);
    }
  };

  const isSubmitting = requestOtpMutation.isPending || registerMutation.isPending;

  return (
    <div className="space-y-4">
      {step === "form" ? (
        <>
          <div className="text-center">
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Create an Account
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Register to save your cartelas, play live rounds & win cash
            </p>
          </div>

          <form onSubmit={handleRequestOtp} className="space-y-3">
            <AuthInput
              label="Full Name"
              type="text"
              placeholder="e.g. Abebe Balcha"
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
            />

            <AuthInput
              label="Create Password"
              isPassword
              placeholder="At least 6 characters"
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
              label="Confirm Password"
              isPassword
              placeholder="Re-enter password"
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
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg shadow-purple-900/25 transition-all hover:bg-purple-600 active:scale-95 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {requestOtpMutation.isPending ? "Sending code..." : "Continue to Verification"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="pt-2 text-center text-xs text-muted-foreground">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => onNavigate("login")}
              className="font-bold text-purple-700 hover:underline dark:text-amber-400"
            >
              Sign In
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={handleCompleteRegister} className="space-y-4">
          <div className="text-center">
            <h2 className="text-xl font-black tracking-tight text-foreground">
              Verify Phone Number
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Enter the 4-digit code sent to{" "}
              <strong className="text-foreground">{toLocalEthiopianPhone(phoneNumber)}</strong>
            </p>
          </div>

          <div className="py-2">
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
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-lg shadow-emerald-900/25 transition-all hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
          >
            {registerMutation.isPending ? "Verifying & Creating..." : "Complete Registration"}
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setStep("form")}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Registration Details
          </button>
        </form>
      )}
    </div>
  );
}

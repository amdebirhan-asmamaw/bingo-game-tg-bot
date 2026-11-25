"use client";

import React, { useState } from "react";
import { AuthInput } from "../auth-input";
import { useLoginMutation, useTelegramAuthMutation } from "../../auth.queries";
import { AccountBlockedAuthError } from "../../auth.api";
import { useAuth } from "../../use-auth";
import { getReadableApiError } from "@/lib/http/api-client";
import { INVALID_PHONE_MESSAGE, isValidEthiopianPhone } from "@/lib/utils/phone.util";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";
import { Phone, Lock, Send, ArrowRight } from "lucide-react";
import { useTma } from "@/lib/telegram/tma-provider";
import { AuthModalMode } from "../../auth.types";

interface LoginViewProps {
  onSuccess: () => void;
  onNavigate: (mode: AuthModalMode, ticket?: string) => void;
}

export function LoginView({ onSuccess, onNavigate }: LoginViewProps) {
  const { initData, isTma } = useTma();
  const { reportAccountBlocked } = useAuth();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const loginMutation = useLoginMutation();
  const telegramAuthMutation = useTelegramAuthMutation();

  const validate = () => {
    let isValid = true;
    if (!phoneNumber.trim()) {
      setPhoneError("Phone number is required");
      isValid = false;
    } else if (!isValidEthiopianPhone(phoneNumber)) {
      setPhoneError(INVALID_PHONE_MESSAGE);
      isValid = false;
    } else {
      setPhoneError(null);
    }

    if (!password) {
      setPasswordError("Password is required");
      isValid = false;
    } else if (password.length < 6) {
      setPasswordError("Password must be at least 6 characters");
      isValid = false;
    } else if (password.length > 72) {
      setPasswordError("Password cannot exceed 72 characters");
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
      const res = await loginMutation.mutateAsync({
        phoneNumber,
        password,
      });
      haptics.notification("success");
      const bonusNote =
        res.welcomeBonusCartelasAwarded && res.welcomeBonusCartelasAwarded > 0
          ? ` 🎉 +${res.welcomeBonusCartelasAwarded} Bonus Cartelas!`
          : "";
      toast.success(`Welcome back! Signed in successfully.${bonusNote}`);
      onSuccess();
    } catch (err: unknown) {
      haptics.notification("error");
      if (err instanceof AccountBlockedAuthError) {
        reportAccountBlocked(err.reason);
        return;
      }
      toast.error(getReadableApiError(err, "Invalid phone number or password"));
    }
  };

  const handleTelegramAuth = async () => {
    if (!initData) {
      const infoMsg = "Open Friends Bingo inside Telegram to use 1-tap sign in.";
      toast.info(infoMsg);
      return;
    }

    try {
      haptics.impact("medium");
      const res = await telegramAuthMutation.mutateAsync(initData);
      if (res.status === "authenticated") {
        haptics.notification("success");
        const bonusNote =
          res.welcomeBonusCartelasAwarded && res.welcomeBonusCartelasAwarded > 0
            ? ` 🎉 +${res.welcomeBonusCartelasAwarded} Bonus Cartelas!`
            : "";
        toast.success(`Signed in with Telegram!${bonusNote}`);
        onSuccess();
      } else if (res.status === "needs_phone") {
        onNavigate("link_phone", res.ticket);
      }
    } catch (err: unknown) {
      haptics.notification("error");
      if (err instanceof AccountBlockedAuthError) {
        reportAccountBlocked(err.reason);
        return;
      }
      toast.error(getReadableApiError(err, "Failed to authenticate with Telegram"));
    }
  };

  const isSubmitting = loginMutation.isPending || telegramAuthMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h2 className="text-xl font-black tracking-tight text-foreground">
          Sign In to Friends Bingo
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Enter your phone and password to continue playing
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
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

        <div className="space-y-1">
          <AuthInput
            label="Password"
            isPassword
            maxLength={72}
            placeholder="Your account password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (passwordError) setPasswordError(null);
            }}
            error={passwordError || undefined}
            icon={<Lock className="h-4 w-4" />}
            disabled={isSubmitting}
            autoComplete="current-password"
          />

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => onNavigate("forgot_password")}
              className="text-xs font-semibold text-purple-700 hover:text-purple-600 dark:text-amber-400 dark:hover:text-amber-300"
            >
              Forgot Password?
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg shadow-purple-900/25 transition-all hover:bg-purple-600 active:scale-95 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
        >
          {loginMutation.isPending ? "Signing in..." : "Sign In"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {/* Telegram 1-tap fast connect option */}
      {isTma && (
        <>
          <div className="relative my-2 flex items-center justify-center">
            <div className="w-full border-t border-border" />
            <span className="absolute bg-card px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              or
            </span>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleTelegramAuth}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 py-3 text-xs font-bold text-sky-500 hover:bg-sky-500/20 active:scale-95 transition-all"
          >
            <Send className="h-4 w-4" />
            {telegramAuthMutation.isPending ? "Connecting Telegram..." : "Fast Sign In with Telegram"}
          </button>
        </>
      )}

      {/* Navigation footer */}
      <div className="pt-2 text-center text-xs text-muted-foreground">
        Don&apos;t have an account?{" "}
        <button
          type="button"
          onClick={() => onNavigate("register")}
          className="font-bold text-purple-700 hover:underline dark:text-amber-400"
        >
          Create Account
        </button>
      </div>
    </div>
  );
}

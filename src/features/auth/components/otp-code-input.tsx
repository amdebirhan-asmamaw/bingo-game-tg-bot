"use client";

import React, { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { RefreshCw } from "lucide-react";

export interface OtpCodeInputProps {
  value: string;
  onChange: (otp: string) => void;
  length?: number;
  onComplete?: (otp: string) => void;
  disabled?: boolean;
  error?: string;
  onResend?: () => Promise<void>;
  resendCooldownSeconds?: number;
}

export function OtpCodeInput({
  value,
  onChange,
  length = 6,
  onComplete,
  disabled = false,
  error,
  onResend,
  resendCooldownSeconds = 60,
}: OtpCodeInputProps) {
  const tAuthModal = useTranslations("authModal");
  const [timeLeft, setTimeLeft] = useState(resendCooldownSeconds);
  const [isResending, setIsResending] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Split string into array of characters
  const digits = Array.from({ length }, (_, i) => value[i] || "");

  // Timer countdown
  useEffect(() => {
    if (timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLeft]);

  const handleChange = (index: number, char: string) => {
    // Only accept numeric characters
    const cleanChar = char.replace(/\D/g, "");
    if (!cleanChar && char !== "") return;

    const newDigits = [...digits];
    newDigits[index] = cleanChar.slice(-1); // Take last entered digit
    const newOtp = newDigits.join("");
    onChange(newOtp);

    haptics.selection();

    // Move to next box if filled
    if (cleanChar && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Trigger complete if filled
    if (newOtp.length === length && onComplete) {
      haptics.notification("success");
      onComplete(newOtp);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        // Move to previous box if current is already empty
        inputRefs.current[index - 1]?.focus();
        const newDigits = [...digits];
        newDigits[index - 1] = "";
        onChange(newDigits.join(""));
      } else {
        const newDigits = [...digits];
        newDigits[index] = "";
        onChange(newDigits.join(""));
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!pasteData) return;

    onChange(pasteData);
    haptics.notification("success");

    const nextIndex = Math.min(pasteData.length, length - 1);
    inputRefs.current[nextIndex]?.focus();

    if (pasteData.length === length && onComplete) {
      onComplete(pasteData);
    }
  };

  const handleResend = async () => {
    if (timeLeft > 0 || isResending || !onResend) return;
    try {
      setIsResending(true);
      haptics.impact("medium");
      await onResend();
      setTimeLeft(resendCooldownSeconds);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        {Array.from({ length }, (_, i) => (
          <input
            key={i}
            ref={(el) => {
              inputRefs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            disabled={disabled}
            value={digits[i] || ""}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.target.select()}
            className={cn(
              "h-12 w-full rounded-2xl border border-border/80 bg-surface-raised text-center text-lg font-black text-foreground shadow-sm transition-all duration-150",
              "focus:border-[#4C1D95] focus:bg-card focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/20 dark:focus:border-[#F5C542] dark:focus:ring-[#F5C542]/20",
              "disabled:cursor-not-allowed disabled:opacity-50",
              digits[i] && "border-[#4C1D95]/40 bg-[#4C1D95]/5 dark:border-[#F5C542]/40 dark:bg-[#F5C542]/5",
              error && "border-rose-500 text-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
            )}
            aria-label={tAuthModal("digitAria", { digit: i + 1 })}
          />
        ))}
      </div>

      {error && (
        <p className="text-center text-xs font-semibold text-rose-500">
          {error}
        </p>
      )}

      {onResend && (
        <div className="flex items-center justify-center pt-1">
          {timeLeft > 0 ? (
            <span className="text-xs font-medium text-muted-foreground">
              {tAuthModal("resendIn", { seconds: timeLeft })}
            </span>
          ) : (
            <button
              type="button"
              disabled={isResending || disabled}
              onClick={handleResend}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4C1D95] transition-transform hover:opacity-85 active:scale-95 dark:text-[#F5C542]"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isResending && "animate-spin")} />
              <span>{isResending ? tAuthModal("sendingCode") : tAuthModal("resendCode")}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

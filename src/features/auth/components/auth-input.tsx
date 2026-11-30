"use client";

import React, { useState, useId } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Eye, EyeOff } from "lucide-react";

export interface AuthInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  labelRight?: React.ReactNode;
  error?: string;
  helperText?: string;
  icon?: React.ReactNode;
  isPassword?: boolean;
}

export const AuthInput = React.forwardRef<HTMLInputElement, AuthInputProps>(
  (
    {
      label,
      labelRight,
      error,
      helperText,
      icon,
      isPassword = false,
      type = "text",
      className,
      disabled,
      ...props
    },
    ref,
  ) => {
    const id = useId();
    const tAuthModal = useTranslations("authModal");
    const [showPassword, setShowPassword] = useState(false);

    const resolvedType = isPassword
      ? showPassword
        ? "text"
        : "password"
      : type;

    return (
      <div className="w-full space-y-1.5 text-left">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={id}
            className="block text-xs font-extrabold tracking-tight text-foreground"
          >
            {label}
          </label>
          {labelRight}
        </div>

        <div className="relative flex items-center">
          {icon && (
            <div className="pointer-events-none absolute left-3.5 flex items-center justify-center text-muted-foreground">
              {icon}
            </div>
          )}

          <input
            id={id}
            ref={ref}
            type={resolvedType}
            disabled={disabled}
            className={cn(
              "w-full rounded-2xl border border-border/80 bg-surface-raised px-4 py-3 text-sm font-medium text-foreground shadow-2xs transition-all duration-150",
              "placeholder:text-muted-foreground/60",
              "focus:border-[#4C1D95] focus:bg-card focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/18 dark:focus:border-[#F5C542] dark:focus:ring-[#F5C542]/20",
              "disabled:cursor-not-allowed disabled:opacity-50",
              icon && "pl-11",
              isPassword && "pr-11",
              error && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
              className,
            )}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={disabled}
              className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-card/60 hover:text-foreground active:scale-95 disabled:pointer-events-none"
              aria-label={
                showPassword
                  ? tAuthModal("hidePassword")
                  : tAuthModal("showPassword")
              }
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {error ? (
          <p className="text-[11px] font-semibold text-rose-500 transition-opacity">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-[11px] text-muted-foreground">{helperText}</p>
        ) : null}
      </div>
    );
  },
);

AuthInput.displayName = "AuthInput";
